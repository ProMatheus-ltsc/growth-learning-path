import { test, expect } from '@playwright/test';

// 12 条 HashRouter 路由在统一壳内可达（每条断言页面根标记），未知路由回落首页并提示。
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

test('routes: 12 条路由均可达且壳常驻', async ({ page }) => {
  for (const [path, testId] of ROUTES) {
    await page.goto(`/#${path}`);
    await expect(page.getByTestId(testId), `路由 ${path} 应渲染 ${testId}`).toBeVisible();
    await expect(page.locator('#layout-mobile-drawer')).toBeVisible();
    await expect(page.getByTestId('not-found-banner')).toHaveCount(0);
  }
});

test('routes: 未知路由回落首页并提示一次', async ({ page }) => {
  await page.goto('/#/no/such/page');
  await expect(page.getByTestId('not-found-banner')).toBeVisible();
  await expect(page).toHaveURL(/#\/$/);
  await expect(page.getByTestId('home-path-picker')).toBeVisible();
});
