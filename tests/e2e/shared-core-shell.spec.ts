import { test, expect } from '@playwright/test';

// 统一壳（@shared/core Layout）：6 项导航、活跃高亮、折叠、免责声明 footer、无控制台错误。
test('shared-core shell: 导航、活跃态、折叠与免责声明', async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !msg.text().includes('favicon')) {
      consoleErrors.push(msg.text());
    }
  });

  await page.goto('/#/');
  const aside = page.locator('#layout-mobile-drawer');
  await expect(aside).toBeVisible();
  await expect(aside).toContainText('AI 时代成长学习路径');

  const nav = aside.getByRole('navigation');
  const labels = ['首页', 'AI 地图', '工具箱', '术语库', '学习统计', '设置'];
  await expect(nav.getByRole('link')).toHaveCount(labels.length);
  for (const label of labels) {
    await expect(nav.getByRole('link', { name: label, exact: true })).toBeVisible();
  }

  // 7 个课题分组（可展开一级组）折叠态为 button
  const groupTitles = [
    '职场沟通与谈判',
    '领导力与管理',
    '元认知与学习方法',
    '职业规划与求职',
    '投资理财',
    '家庭与亲密关系',
    '副业与商业化',
  ];
  await expect(nav.getByRole('button')).toHaveCount(groupTitles.length);
  for (const title of groupTitles) {
    await expect(nav.getByRole('button', { name: title })).toBeVisible();
  }
  // 展开课题分组 → 模块叶子链接可见
  await nav.getByRole('button', { name: '职场沟通与谈判' }).click();
  await expect(nav.getByRole('link', { name: '沟通基本功与识人' })).toHaveAttribute(
    'href',
    '#/subject/communication/module/c1/learn',
  );
  await nav.getByRole('button', { name: '职场沟通与谈判' }).click();
  await expect(nav.getByRole('link', { name: '沟通基本功与识人' })).toHaveCount(0);

  // 首页为当前路由 → 活跃高亮
  await expect(nav.getByRole('link', { name: '首页' })).toHaveClass(/bg-blue-50/);

  // 点击导航 → hash 路由切换，活跃态跟随
  await nav.getByRole('link', { name: 'AI 地图' }).click();
  await expect(page).toHaveURL(/#\/ai-map/);
  await expect(page.getByTestId('aimap-page')).toBeVisible();
  await expect(nav.getByRole('link', { name: 'AI 地图' })).toHaveClass(/bg-blue-50/);
  await expect(nav.getByRole('link', { name: '首页' })).not.toHaveClass(/bg-blue-50/);

  // 折叠/展开侧边栏
  await page.getByTitle('折叠侧边栏').click();
  await expect(aside).toHaveClass(/\bw-16\b/);
  await page.getByTitle('展开侧边栏').click();
  await expect(aside).toHaveClass(/\bw-60\b/);

  // 免责声明 footer 在每个路由可见
  await expect(page.getByTestId('site-disclaimer')).toBeVisible();
  await expect(page.getByTestId('site-disclaimer')).toContainText('不构成投资建议');

  expect(consoleErrors).toEqual([]);
});
