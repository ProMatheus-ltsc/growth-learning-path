import { test, expect } from '@playwright/test';

// TC-012：/toolbox 四个计算器使用固定样例值，结果区字面值必须逐一匹配。
// 同一组样例值也作为 tests/toolbox.test.ts 的单测 fixture。
test('toolbox: 四个计算器样例值', async ({ page }) => {
  await page.goto('/#/toolbox');
  await expect(page.getByTestId('toolbox-page')).toBeVisible();

  // 1) BATNA：备选 12000、现职 10000 → 差额 2000
  await page.getByTestId('batna-reservation').fill('12000');
  await page.getByTestId('batna-target').fill('10000');
  await expect(page.getByTestId('batna-result')).toContainText('差额：2000 元');
  await expect(page.getByTestId('batna-result')).toContainText('可接受区间：10000 – 12000 元');

  // 2) 复利：本金 10000、年化 4%、10 年 → 终值 14802.44
  await page.getByTestId('compound-principal').fill('10000');
  await page.getByTestId('compound-rate').fill('4');
  await page.getByTestId('compound-years').fill('10');
  await expect(page.getByTestId('compound-result')).toContainText('终值：14802.44 元');

  // 3) 看涨期权：权利金 5、行权价 100、到期标的价格 120 → 盈亏 15、盈亏平衡点 105
  await page.getByTestId('option-strike').fill('100');
  await page.getByTestId('option-premium').fill('5');
  await page.getByTestId('option-spot').fill('120');
  await expect(page.getByTestId('option-result')).toContainText('到期盈亏：15 元');
  await expect(page.getByTestId('option-result')).toContainText('盈亏平衡点：105 元');

  // 4) 时间预算：每周 5 小时 × 2 周 = 10 小时；权重 0.5/0.3/0.2 → 5/3/2 小时
  await page.getByTestId('time-hours').fill('5');
  await page.getByTestId('time-weeks').fill('2');
  await expect(page.getByTestId('time-weight-1')).toHaveValue('0.5');
  await expect(page.getByTestId('time-weight-2')).toHaveValue('0.3');
  await expect(page.getByTestId('time-weight-3')).toHaveValue('0.2');
  await expect(page.getByTestId('time-total')).toContainText('总时长：10 小时');
  await expect(page.getByTestId('time-alloc-1')).toContainText('5 小时');
  await expect(page.getByTestId('time-alloc-2')).toContainText('3 小时');
  await expect(page.getByTestId('time-alloc-3')).toContainText('2 小时');
});

// M-6 / F-008 failureModes：年限 ≤0 拒绝计算且不复用上次结果；超出合理范围仅警告仍按公式计算。
test('toolbox: 复利输入边界与超范围警告', async ({ page }) => {
  await page.goto('/#/toolbox');
  await expect(page.getByTestId('toolbox-page')).toBeVisible();

  await page.getByTestId('compound-principal').fill('10000');
  await page.getByTestId('compound-rate').fill('4');
  await page.getByTestId('compound-years').fill('10');
  await expect(page.getByTestId('compound-result')).toContainText('终值：14802.44 元');

  // 年限 0：拒绝计算，结果区清空为「—」，不复用上次结果
  await page.getByTestId('compound-years').fill('0');
  await expect(page.getByText('年限需 ≥1，不复用上次结果。')).toBeVisible();
  await expect(page.getByTestId('compound-result')).toHaveText('—');
  await expect(page.getByTestId('compound-result')).not.toContainText('终值');

  // 年限 81：仅提示超出合理范围，结果仍按公式计算
  await page.getByTestId('compound-years').fill('81');
  await expect(page.getByTestId('compound-years-warning')).toContainText('年限 > 80 年');
  await expect(page.getByTestId('compound-result')).toContainText('终值：');

  // 年化 1001%：仅提示超出合理范围，结果仍按公式计算
  await page.getByTestId('compound-years').fill('10');
  await page.getByTestId('compound-rate').fill('1001');
  await expect(page.getByTestId('compound-rate-warning')).toContainText('年化收益率 > 1000%');
  await expect(page.getByTestId('compound-result')).toContainText('终值：');
});
