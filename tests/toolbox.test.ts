import { describe, it, expect } from 'vitest';
import {
  DEFAULT_TIME_WEIGHTS,
  batna,
  compound,
  compoundBounds,
  formatNumber,
  optionPnl,
  round2,
  timeBudget,
} from '../src/lib/toolbox';

// 与 S3 TC-012 完全一致的样例值：页面 E2E 与这里的单测共用同一组 fixture。
describe('toolbox: BATNA 谈判区间', () => {
  it('TC-012 fixture：备选 12000 / 现职 10000 → 差额 2000', () => {
    const result = batna(12000, 10000, 0);
    expect(result.gap).toBe(2000);
    expect(result.zopaLow).toBe(10000);
    expect(result.zopaHigh).toBe(12000);
    expect(result.zopaWidth).toBe(2000);
  });

  it('保留价抬高后区间收窄', () => {
    const result = batna(12000, 10000, 11000);
    expect(result.zopaLow).toBe(11000);
    expect(result.zopaHigh).toBe(12000);
    expect(result.zopaWidth).toBe(1000);
  });

  it('保留价高于备选时没有谈判空间，宽度为 0 而不是负数', () => {
    const result = batna(12000, 10000, 15000);
    expect(result.zopaWidth).toBe(0);
  });

  it('备选低于现职时差额为负', () => {
    expect(batna(8000, 10000, 0).gap).toBe(-2000);
  });

  it('全部为 0 时结果全为 0', () => {
    expect(batna(0, 0, 0)).toMatchObject({
      alternative: 0,
      current: 0,
      walkAway: 0,
      gap: 0,
      zopaLow: 0,
      zopaHigh: 0,
      zopaWidth: 0,
    });
  });
});

describe('toolbox: 复利终值', () => {
  it('TC-012 fixture：本金 10000、年化 4%、10 年 → 14802.44', () => {
    const result = compound(10000, 0.04, 10);
    expect(result.futureValue).toBe(14802.44);
    expect(result.interest).toBe(4802.44);
  });

  it('0 年返回本金，收益为 0', () => {
    const result = compound(10000, 0.04, 0);
    expect(result.futureValue).toBe(10000);
    expect(result.interest).toBe(0);
  });

  it('本金为 0 时终值为 0', () => {
    expect(compound(0, 0.04, 10).futureValue).toBe(0);
  });

  it('年化为 0 时终值等于本金', () => {
    expect(compound(5000, 0, 10).futureValue).toBe(5000);
  });

  it('负收益率按公式折减', () => {
    expect(compound(1000, -0.1, 2).futureValue).toBe(810);
  });
});

describe('toolbox: 复利输入边界（F-008 failureModes）', () => {
  it('年限 ≤0 视为非法（0 也拒绝，页面提示年限需 ≥1）', () => {
    expect(compoundBounds(0, 4).yearsInvalid).toBe(true);
    expect(compoundBounds(-1, 4).yearsInvalid).toBe(true);
    expect(compoundBounds(1, 4).yearsInvalid).toBe(false);
  });

  it('年化 >1000% 标记越界（仍按公式计算）', () => {
    expect(compoundBounds(10, 1000).rateOutOfRange).toBe(false);
    expect(compoundBounds(10, 1000.01).rateOutOfRange).toBe(true);
  });

  it('年限 >80 标记越界（仍按公式计算）', () => {
    expect(compoundBounds(80, 4).yearsOutOfRange).toBe(false);
    expect(compoundBounds(81, 4).yearsOutOfRange).toBe(true);
  });

  it('空输入不触发非法或越界', () => {
    expect(compoundBounds(null, null)).toEqual({
      yearsInvalid: false,
      rateOutOfRange: false,
      yearsOutOfRange: false,
    });
  });
});

describe('toolbox: 期权到期盈亏（看涨）', () => {
  it('TC-012 fixture：行权价 100、权利金 5、标的价格 120 → 盈亏 15、平衡点 105', () => {
    const result = optionPnl(100, 5, 120, 'long');
    expect(result.intrinsic).toBe(20);
    expect(result.pnl).toBe(15);
    expect(result.breakeven).toBe(105);
  });

  it('到期低于行权价时只亏权利金', () => {
    expect(optionPnl(100, 5, 80, 'long').pnl).toBe(-5);
  });

  it('到期等于行权价时只亏权利金', () => {
    expect(optionPnl(100, 5, 100, 'long').pnl).toBe(-5);
  });

  it('标的价格正好在盈亏平衡点时盈亏为 0', () => {
    expect(optionPnl(100, 5, 105, 'long').pnl).toBe(0);
  });

  it('卖出方向盈亏反向，平衡点不变', () => {
    const result = optionPnl(100, 5, 120, 'short');
    expect(result.pnl).toBe(-15);
    expect(result.breakeven).toBe(105);
  });

  it('全部为 0 时盈亏与平衡点均为 0', () => {
    expect(optionPnl(0, 0, 0, 'long')).toMatchObject({ intrinsic: 0, pnl: 0, breakeven: 0 });
  });
});

describe('toolbox: 时间预算分配', () => {
  it('TC-012 fixture：5 小时/周 × 2 周 = 10 小时，权重 0.5/0.3/0.2 → 5/3/2', () => {
    const result = timeBudget(5, 2, DEFAULT_TIME_WEIGHTS);
    expect(result.total).toBe(10);
    expect(result.allocations).toEqual([5, 3, 2]);
    expect(result.unallocated).toBe(0);
  });

  it('0 小时时全部分配为 0', () => {
    const result = timeBudget(0, 2);
    expect(result.total).toBe(0);
    expect(result.allocations).toEqual([0, 0, 0]);
  });

  it('0 周时总时长为 0', () => {
    expect(timeBudget(5, 0).total).toBe(0);
  });

  it('自定义权重按比例拆分，并报告未分配余量', () => {
    const result = timeBudget(10, 1, [0.5, 0.5, 0]);
    expect(result.allocations).toEqual([5, 5, 0]);
    expect(result.unallocated).toBe(0);
    const partial = timeBudget(10, 1, [0.2, 0.2, 0.2]);
    expect(partial.allocations).toEqual([2, 2, 2]);
    expect(partial.unallocated).toBe(4);
  });
});

describe('toolbox: 数值格式化', () => {
  it('整数不带小数位，非整数保留两位', () => {
    expect(formatNumber(2000)).toBe('2000');
    expect(formatNumber(14802.44)).toBe('14802.44');
    expect(formatNumber(1.005)).toBe('1.00');
  });

  it('非有限值显示占位符', () => {
    expect(formatNumber(Number.NaN)).toBe('—');
    expect(formatNumber(Number.POSITIVE_INFINITY)).toBe('—');
  });

  it('round2 消除浮点尾差', () => {
    expect(round2(0.1 + 0.2)).toBe(0.3);
    expect(round2(1.005)).toBe(1.01);
  });
});
