import { test, expect } from '@playwright/test';

// 响应式壳：桌面侧边栏常驻；<lg 断点下汉堡按钮打开 dialog 抽屉，Esc 关闭且焦点回到汉堡。
test('responsive: 桌面侧边栏常驻，无汉堡按钮', async ({ page }) => {
  await page.goto('/#/');
  const aside = page.locator('#layout-mobile-drawer');
  await expect(aside).toBeVisible();
  await expect(aside).toHaveClass(/\bw-60\b/);
  await expect(page.getByRole('button', { name: '打开菜单' })).toBeHidden();
});

test.describe('responsive: 移动端 375x812', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test('汉堡按钮打开抽屉、Esc 关闭并恢复焦点、导航后自动收起', async ({ page }) => {
    await page.goto('/#/');
    const hamburger = page.getByRole('button', { name: '打开菜单' });
    await expect(hamburger).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await hamburger.click();
    const drawer = page.getByRole('dialog', { name: 'AI 时代成长学习路径' });
    await expect(drawer).toBeVisible();
    await expect(drawer).toHaveAttribute('aria-modal', 'true');

    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(hamburger).toBeFocused();

    await hamburger.click();
    await expect(drawer).toBeVisible();
    await drawer.getByRole('link', { name: '术语库' }).click();
    await expect(page).toHaveURL(/#\/glossary/);
    await expect(page.getByTestId('glossary-page')).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
});
