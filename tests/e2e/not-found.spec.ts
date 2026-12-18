import { test, expect } from '@playwright/test';

// m-1：未知路由重定向首页并给出一次性提示；刷新后不再复现。
test('router: 未知路由重定向首页并提示一次', async ({ page }) => {
  await page.goto('/#/no/such/page');
  await expect(page.getByTestId('not-found-banner')).toBeVisible();
  await expect(page.getByTestId('not-found-banner')).toContainText('页面不存在，已返回首页');
  await expect(page).toHaveURL(/#\/$/);
  await expect(page.getByTestId('path-A')).toBeVisible();

  // history.state 已被 replace 清空，刷新后提示不再出现
  await page.reload();
  await expect(page.getByTestId('not-found-banner')).toHaveCount(0);
  await expect(page.getByTestId('path-A')).toBeVisible();
});
