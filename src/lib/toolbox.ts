// 工具箱四个计算器的纯函数口径（F-008）。
// 所有函数不依赖 DOM / 存储，便于单测；页面只负责收集输入与格式化展示。
// 金额统一按两位小数四舍五入（round2），时间预算按小时展示。

/** 两位小数四舍五入；避免浮点尾差影响展示与断言。 */
export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** 数值展示：整数不带小数位，非整数保留两位；非有限值显示占位符。 */
export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return '—';
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

// ---------------------------------------------------------------------------
// 1) BATNA 谈判区间
// ---------------------------------------------------------------------------
export interface BatnaResult {
  /** 备选方案价值（BATNA：谈不成时的最佳替代） */
  alternative: number;
  /** 现职价值 / 当前报价 */
  current: number;
  /** 保留价（最低可接受值） */
  walkAway: number;
  /** 差额 = 备选 − 现职；正数表示换备选的收益，负数表示现职更优 */
  gap: number;
  /** 可接受区间下限 = max(保留价, min(备选, 现职)) */
  zopaLow: number;
  /** 可接受区间上限 = max(备选, 现职) */
  zopaHigh: number;
  /** ZOPA 宽度；保留价高于上限时为 0 */
  zopaWidth: number;
}

/**
 * BATNA 与 ZOPA：
 * - 差额固定为「备选 − 现职」，TC-012 样例 12000 − 10000 = 2000；
 * - 可接受区间从「保留价」与「备选/现职较低者」中取较大值，到两者较高值；
 * - 保留价高于区间上限说明没有谈判空间，宽度按 0 计（不出现负数）。
 */
export function batna(reservation: number, target: number, walkAway = 0): BatnaResult {
  const low = Math.max(walkAway, Math.min(reservation, target));
  const high = Math.max(reservation, target);
  return {
    alternative: reservation,
    current: target,
    walkAway,
    gap: round2(reservation - target),
    zopaLow: round2(low),
    zopaHigh: round2(high),
    zopaWidth: round2(Math.max(0, high - low)),
  };
}

// ---------------------------------------------------------------------------
// 2) 复利终值
// ---------------------------------------------------------------------------
export interface CompoundResult {
  principal: number;
  /** 年化收益率（小数，如 4% 传 0.04） */
  rate: number;
  years: number;
  /** 复利终值 = 本金 × (1 + 年化)^年限，两位小数 */
  futureValue: number;
  /** 累计收益 = 终值 − 本金 */
  interest: number;
}

/**
 * 复利终值。rate 使用小数口径（页面把百分数除以 100）。
 * years ≤ 0 由调用方拦截并提示「年限需 ≥1」，结果区不复用上次计算结果；
 * 年化 >1000% 或年限 >80 由页面提示超出合理范围，但仍按本公式计算。
 */
export function compound(principal: number, rate: number, years: number): CompoundResult {
  const futureValue = round2(principal * Math.pow(1 + rate, years));
  return {
    principal,
    rate,
    years,
    futureValue,
    interest: round2(futureValue - principal),
  };
}

/** 页面输入边界（F-008）：年限 ≤0 拒绝；年化 >1000%、年限 >80 仅提示风险仍按公式计算。 */
export interface CompoundBounds {
  yearsInvalid: boolean;
  rateOutOfRange: boolean;
  yearsOutOfRange: boolean;
}

export function compoundBounds(
  years: number | null,
  ratePercent: number | null,
): CompoundBounds {
  return {
    yearsInvalid: years !== null && years <= 0,
    rateOutOfRange: ratePercent !== null && ratePercent > 1000,
    yearsOutOfRange: years !== null && years > 80,
  };
}

// ---------------------------------------------------------------------------
// 3) 期权到期盈亏（看涨期权）
// ---------------------------------------------------------------------------
export type OptionPosition = 'long' | 'short';

export interface OptionPnlResult {
  position: OptionPosition;
  /** 到期内在价值 = max(标的价格 − 行权价, 0) */
  intrinsic: number;
  /** 到期盈亏 = 内在价值 − 权利金（卖出方向取反） */
  pnl: number;
  /** 盈亏平衡点 = 行权价 + 权利金 */
  breakeven: number;
}

/**
 * 看涨期权到期盈亏。position=long 为买入（付出权利金），short 为卖出（收取权利金）。
 * TC-012 样例：行权价 100、权利金 5、标的价格 120 → 内在价值 20、盈亏 15、平衡点 105。
 */
export function optionPnl(
  strike: number,
  premium: number,
  spot: number,
  position: OptionPosition = 'long',
): OptionPnlResult {
  const intrinsic = Math.max(spot - strike, 0);
  const direction = position === 'short' ? -1 : 1;
  return {
    position,
    intrinsic: round2(intrinsic),
    pnl: round2(direction * (intrinsic - premium)),
    breakeven: round2(strike + premium),
  };
}

// ---------------------------------------------------------------------------
// 4) 时间预算分配
// ---------------------------------------------------------------------------
/** 默认三档权重：主业 / 成长 / 缓冲（TC-012 样例 0.5 / 0.3 / 0.2）。 */
export const DEFAULT_TIME_WEIGHTS: readonly number[] = [0.5, 0.3, 0.2];

export interface TimeBudgetResult {
  /** 总时长 = 每周可用小时 × 周数 */
  total: number;
  weights: number[];
  /** 按权重折算的小时数，与 weights 一一对应 */
  allocations: number[];
  /** 权重和不为 1 时未分配的余量 */
  unallocated: number;
}

/**
 * 时间预算：total = hoursPerWeek × weeks，再按权重拆分。
 * TC-012 样例：5 小时/周 × 2 周 = 10 小时，权重 0.5/0.3/0.2 → 5/3/2 小时。
 */
export function timeBudget(
  hoursPerWeek: number,
  weeks: number,
  weights: readonly number[] = DEFAULT_TIME_WEIGHTS,
): TimeBudgetResult {
  const total = round2(hoursPerWeek * weeks);
  const allocations = weights.map((weight) => round2(total * weight));
  const allocated = round2(allocations.reduce((sum, value) => sum + value, 0));
  return {
    total,
    weights: [...weights],
    allocations,
    unallocated: round2(Math.max(0, total - allocated)),
  };
}
