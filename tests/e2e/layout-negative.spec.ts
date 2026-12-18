import { test, expect } from '@playwright/test';

// TC-012：无效模块路由不白屏、渲染不可用提示、侧边栏与首页入口仍可见、既有 12 路由不受影响。
const VALID_ROUTES: Array<[string, string]> = [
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

test('layout-negative: 无效模块路由不白屏且既有 12 路由不受影响（TC-012）', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (err) => pageErrors.push(String(err)));
  await page.setViewportSize({ width: 1280, height: 800 });

  const drawer = page.locator('#layout-mobile-drawer');
  const invalidRoutes = [
    '/#/subject/communication/module/does-not-exist/learn',
    '/#/subject/no-such-subject/module/x/quiz',
  ];

  for (const route of invalidRoutes) {
    await page.goto(route);
    // 不白屏：页面正文非空，且渲染不可用空态提示
    const bodyText = (await page.locator('body').innerText()).trim();
    expect(bodyText.length, `无效路由 ${route} 页面正文不应为空`).toBeGreaterThan(0);
    await expect(page.getByText('模块信息不可用').first()).toBeVisible();
    await expect(page.getByTestId('module-chrome')).toBeVisible();

    // 侧边栏与首页入口仍可见
    await expect(drawer).toBeVisible();
    await expect(drawer.getByRole('navigation').getByRole('link', { name: '首页', exact: true })).toBeVisible();
  }

  // 既有 12 条路由不受影响
  for (const [path, testId] of VALID_ROUTES) {
    await page.goto(`/#${path}`);
    await expect(page.getByTestId(testId), `路由 ${path} 应渲染 ${testId}`).toBeVisible();
    const bodyText = (await page.locator('body').innerText()).trim();
    expect(bodyText.length, `路由 ${path} 页面正文不应为空`).toBeGreaterThan(0);
    await expect(drawer).toBeVisible();
  }

  expect(pageErrors).toEqual([]);
});
