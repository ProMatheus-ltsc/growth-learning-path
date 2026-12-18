import { test, expect } from '@playwright/test';

// TC-001 / TC-002：分组侧边栏（首页 + 7 课题分组含 22 模块 + 5 功能入口）与模块跳转/高亮/路由。
const SUBJECTS = [
  '职场沟通与谈判',
  '领导力与管理',
  '元认知与学习方法',
  '职业规划与求职',
  '投资理财',
  '家庭与亲密关系',
  '副业与商业化',
];

const FUNCTIONS = ['AI 地图', '工具箱', '术语库', '学习统计', '设置'];

const ROUTES: Array<[string, string]> = [
  ['/', 'home-path-picker'],
  ['/subject/communication', 'subject-page'],
  ['/subject/communication/module/c1/learn', 'mastery-card'],
  ['/subject/communication/module/c1/quiz', 'quiz-start'],
  ['/subject/communication/module/c1/subjective', 'subjective-open'],
  ['/subject/communication/module/c1/task', 'task-open'],
  ['/subject/communication/module/c1/milestone', 'milestone-status'],
  ['/ai-map', 'aimap-page'],
  ['/toolbox', 'toolbox-page'],
  ['/glossary', 'glossary-page'],
  ['/stats', 'stats-page'],
  ['/settings', 'settings-page'],
];

test('layout-nav: 7 个课题分组共 22 个模块链接、5 个功能入口与首页高亮', async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !msg.text().includes('favicon')) {
      consoleErrors.push(msg.text());
    }
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/#/');

  const aside = page.locator('#layout-mobile-drawer');
  await expect(aside).toBeVisible();
  await expect(aside).toContainText('AI 时代成长学习路径');

  const nav = aside.getByRole('navigation');
  const homeLink = nav.getByRole('link', { name: '首页', exact: true });
  await expect(homeLink).toBeVisible();
  await expect(homeLink).toHaveClass(/bg-blue-50/);

  // 7 个课题分组（可展开一级组）
  await expect(nav.getByRole('button')).toHaveCount(SUBJECTS.length);
  for (const title of SUBJECTS) {
    const group = nav.getByRole('button', { name: title });
    await expect(group).toBeVisible();
    await group.click();
  }

  // 展开后共 22 个模块链接
  const moduleLinks = nav.locator('a[href*="/module/"][href$="/learn"]');
  await expect(moduleLinks).toHaveCount(22);
  await expect(nav.getByRole('link', { name: '沟通基本功与识人' })).toBeVisible();

  // 5 个功能入口
  for (const label of FUNCTIONS) {
    await expect(nav.getByRole('link', { name: label, exact: true })).toBeVisible();
  }

  expect(consoleErrors).toEqual([]);
});

test('layout-nav: 分组展开 → 模块跳转高亮 → 12 路由可达 → 未知路由回落首页', async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !msg.text().includes('favicon')) {
      consoleErrors.push(msg.text());
    }
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/#/');

  const aside = page.locator('#layout-mobile-drawer');
  const nav = aside.getByRole('navigation');
  await nav.getByRole('button', { name: '职场沟通与谈判' }).click();
  await nav.getByRole('link', { name: '沟通基本功与识人' }).click();

  await expect(page).toHaveURL(/#\/subject\/communication\/module\/c1\/learn$/);
  await expect(page.getByTestId('mastery-card')).toBeVisible();
  const activeLeaf = nav.getByRole('link', { name: '沟通基本功与识人' });
  await expect(activeLeaf).toBeVisible();
  await expect(activeLeaf).toHaveClass(/bg-blue-50/);

  // 遍历 ROUTES 表逐页断言主节点与侧边栏可见
  for (const [path, testId] of ROUTES) {
    await page.goto(`/#${path}`);
    await expect(page.getByTestId(testId), `路由 ${path} 应渲染 ${testId}`).toBeVisible();
    await expect(aside).toBeVisible();
  }

  // 未知 hash 回落首页并提示；首页入口高亮
  await page.goto('/#/no/such/page');
  await expect(page).toHaveURL(/#\/$/);
  await expect(page.getByTestId('not-found-banner')).toBeVisible();
  await expect(nav.getByRole('link', { name: '首页', exact: true })).toHaveClass(/bg-blue-50/);

  expect(consoleErrors).toEqual([]);
});
