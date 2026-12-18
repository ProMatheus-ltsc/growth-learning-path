import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

// TC-003 / TC-004：模块外壳 ModuleChrome（面包屑、头卡、阶段链接条）与五阶段跳转。
const STAGES: Array<{ stage: string; name: RegExp; testId: string }> = [
  { stage: 'learn', name: /学.*节点内容/, testId: 'mastery-card' },
  { stage: 'quiz', name: /练.*客观题/, testId: 'quiz-start' },
  { stage: 'subjective', name: /考.*主观题/, testId: 'subjective-open' },
  { stage: 'task', name: /做.*实践任务/, testId: 'task-open' },
  { stage: 'milestone', name: /过.*里程碑/, testId: 'milestone-status' },
];
const BASE = '/#/subject/communication/module/c1';

test('module-chrome: 五阶段页外壳字段与阶段链接（TC-003）', async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !msg.text().includes('favicon')) {
      consoleErrors.push(msg.text());
    }
  });
  await page.setViewportSize({ width: 1280, height: 800 });

  // src/pages 下不得残留 StageNav
  const pagesDir = path.resolve(process.cwd(), 'src/pages');
  const offenders: string[] = [];
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (fs.readFileSync(full, 'utf8').includes('StageNav')) offenders.push(full);
    }
  };
  walk(pagesDir);
  expect(offenders).toEqual([]);

  for (const { stage } of STAGES) {
    await page.goto(`${BASE}/${stage}`);
    const chrome = page.getByTestId('module-chrome');
    await expect(chrome).toBeVisible();

    // 面包屑：返回课题链接 + 模块序号
    const crumbs = chrome.locator('nav[aria-label="面包屑"]');
    const back = crumbs.getByRole('link', { name: '职场沟通与谈判' });
    await expect(back).toBeVisible();
    await expect(back).toHaveAttribute('href', '#/subject/communication');
    await expect(crumbs).toContainText('模块 1');

    // 模块头卡：标题、深度、AI 档位、权重、及格分、code，且无 undefined/NaN
    const header = page.getByTestId('module-header-card');
    await expect(header).toContainText('沟通基本功与识人');
    await expect(header).toContainText('深度 deep');
    await expect(header).toContainText('人机协作');
    await expect(header).toContainText('权重 1.5');
    await expect(header).toContainText('及格 80 分');
    await expect(header).toContainText('C1');
    const chromeText = await chrome.innerText();
    expect(chromeText).not.toContain('undefined');
    expect(chromeText).not.toContain('NaN');

    // 阶段链接条：恰好 5 个链接，各 1 个（emoji + 单字 + 提示）
    const stageNav = chrome.locator('nav[aria-label="模块阶段"]');
    await expect(stageNav.getByRole('link')).toHaveCount(STAGES.length);
    for (const { name } of STAGES) {
      await expect(stageNav.getByRole('link', { name })).toHaveCount(1);
    }
  }

  expect(consoleErrors).toEqual([]);
});

test('module-chrome: 五阶段跳转、aria-current 同步与面包屑返回（TC-004）', async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !msg.text().includes('favicon')) {
      consoleErrors.push(msg.text());
    }
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`${BASE}/milestone`);

  for (const { stage, name, testId } of STAGES) {
    await expect(page.getByTestId('module-chrome')).toBeVisible();
    const stageNav = page.getByTestId('module-chrome').locator('nav[aria-label="模块阶段"]');
    await stageNav.getByRole('link', { name }).click();

    await expect(page).toHaveURL(new RegExp(`#/subject/communication/module/c1/${stage}$`));
    const activeLink = stageNav.getByRole('link', { name });
    await expect(activeLink).toHaveAttribute('aria-current', 'page');
    await expect(activeLink).toHaveClass(/border-blue-600/);
    await expect(page.getByTestId(testId)).toBeVisible();

    for (const other of STAGES.filter((item) => item.name.source !== name.source)) {
      await expect(stageNav.getByRole('link', { name: other.name })).not.toHaveAttribute(
        'aria-current',
        'page',
      );
    }
  }

  // 面包屑返回课题页
  await page
    .getByTestId('module-chrome')
    .locator('nav[aria-label="面包屑"]')
    .getByRole('link', { name: '职场沟通与谈判' })
    .click();
  await expect(page).toHaveURL(/#\/subject\/communication$/);
  await expect(page.getByTestId('subject-page')).toBeVisible();

  expect(consoleErrors).toEqual([]);
});
