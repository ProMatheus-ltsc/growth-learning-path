import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

// TC-007：视觉基线（body、.card、.subject-tint、.markdown-body）与各页容器最大宽度 / 无横向滚动。
const PAGES: Array<{ path: string; testId: string; maxWidth: number }> = [
  { path: '/', testId: 'home-path-picker', maxWidth: 896 },
  { path: '/subject/communication', testId: 'subject-page', maxWidth: 896 },
  { path: '/subject/communication/module/c1/learn', testId: 'module-chrome', maxWidth: 1024 },
  { path: '/subject/communication/module/c1/quiz', testId: 'module-chrome', maxWidth: 1024 },
  { path: '/subject/communication/module/c1/subjective', testId: 'module-chrome', maxWidth: 1024 },
  { path: '/subject/communication/module/c1/task', testId: 'module-chrome', maxWidth: 1024 },
  { path: '/subject/communication/module/c1/milestone', testId: 'module-chrome', maxWidth: 1024 },
  { path: '/ai-map', testId: 'aimap-page', maxWidth: 896 },
  { path: '/toolbox', testId: 'toolbox-page', maxWidth: 896 },
  { path: '/glossary', testId: 'glossary-page', maxWidth: 896 },
  { path: '/stats', testId: 'stats-page', maxWidth: 768 },
  { path: '/settings', testId: 'settings-page', maxWidth: 672 },
];

test('layout-visual: 源码含视觉基线规则（TC-007 grep）', () => {
  const css = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
  expect(css).toContain('.card');
  expect(css).toContain('.subject-tint');
  expect(css).toContain('--sc: #2563eb');
  expect(css).toContain('.markdown-body');

  const learn = fs.readFileSync(path.resolve(process.cwd(), 'src/pages/ModuleLearn.tsx'), 'utf8');
  expect(learn).toContain('markdown-body');
  const subjective = fs.readFileSync(path.resolve(process.cwd(), 'src/pages/Subjective.tsx'), 'utf8');
  expect(subjective).toContain('markdown-body');
});

test('layout-visual: body/.card/.subject-tint/.markdown-body 计算样式（TC-007）', async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !msg.text().includes('favicon')) {
      consoleErrors.push(msg.text());
    }
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/#/subject/communication/module/c1/learn');
  await expect(page.getByTestId('module-chrome')).toBeVisible();

  // body：slate-100 背景 + slate-800 文字
  const bodyStyle = await page.evaluate(() => {
    const style = getComputedStyle(document.body);
    return { backgroundColor: style.backgroundColor, color: style.color };
  });
  expect(bodyStyle.backgroundColor).toBe('rgb(241, 245, 249)');
  expect(bodyStyle.color).toBe('rgb(30, 41, 59)');

  // .card：白底、圆角 12px、浅灰边框
  const cardStyle = await page.locator('.card').first().evaluate((node) => {
    const style = getComputedStyle(node);
    return {
      backgroundColor: style.backgroundColor,
      borderRadius: style.borderRadius,
      borderTopColor: style.borderTopColor,
    };
  });
  expect(cardStyle.backgroundColor).toBe('rgb(255, 255, 255)');
  expect(cardStyle.borderRadius).toBe('12px');
  expect(cardStyle.borderTopColor).toBe('rgb(226, 232, 240)');

  // .subject-tint：--sc 为 #2563eb，模块头卡的色条使用该色
  const tintSc = await page
    .locator('.subject-tint')
    .first()
    .evaluate((node) => getComputedStyle(node).getPropertyValue('--sc').trim());
  expect(tintSc).toBe('#2563eb');
  const headerStripe = await page
    .getByTestId('module-color-stripe')
    .evaluate((node) => getComputedStyle(node).backgroundColor);
  expect(headerStripe).toBe('rgb(37, 99, 235)');

  // .markdown-body：15px 字号 + 约 1.75 行高；学页节点正文使用之
  const markdown = page.getByTestId('node-article').locator('.markdown-body').first();
  await expect(markdown).toBeVisible();
  const markdownStyle = await markdown.evaluate((node) => {
    const style = getComputedStyle(node);
    return { fontSize: style.fontSize, lineHeight: style.lineHeight };
  });
  expect(markdownStyle.fontSize).toBe('15px');
  expect(parseFloat(markdownStyle.lineHeight) / parseFloat(markdownStyle.fontSize)).toBeGreaterThanOrEqual(
    1.7,
  );

  // 主观题参考解析使用 .markdown-body
  await page.goto('/#/subject/communication/module/c1/subjective');
  await page.getByTestId('subjective-open').click();
  const details = page.locator('details').first();
  await details.locator('summary').click();
  await expect(details.locator('.markdown-body')).toBeVisible();

  expect(consoleErrors).toEqual([]);
});

test('layout-visual: 375 与 1280 视口下各页容器最大宽度、居中且无横向滚动（TC-007）', async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !msg.text().includes('favicon')) {
      consoleErrors.push(msg.text());
    }
  });

  for (const viewport of [
    { width: 375, height: 812 },
    { width: 1280, height: 800 },
  ]) {
    await page.setViewportSize(viewport);
    for (const target of PAGES) {
      await page.goto(`/#${target.path}`);
      const container = page.getByTestId(target.testId).first();
      await expect(container, `${viewport.width} 视口 ${target.path} 容器应可见`).toBeVisible();

      const box = await container.boundingBox();
      expect(box).not.toBeNull();
      if (box) {
        expect(
          box.width,
          `${viewport.width} 视口 ${target.path} 容器宽 ${box.width} 应 ≤ ${target.maxWidth}`,
        ).toBeLessThanOrEqual(target.maxWidth + 1);
      }

      // 居中：容器中心与父容器中心对齐（容差 2px）
      const centers = await container.evaluate((node) => {
        const parent = node.parentElement;
        if (!parent) return null;
        const own = node.getBoundingClientRect();
        const parentRect = parent.getBoundingClientRect();
        return {
          ownCenter: own.x + own.width / 2,
          parentCenter: parentRect.x + parentRect.width / 2,
        };
      });
      expect(centers).not.toBeNull();
      if (centers) {
        expect(
          Math.abs(centers.ownCenter - centers.parentCenter),
          `${viewport.width} 视口 ${target.path} 容器应居中`,
        ).toBeLessThanOrEqual(2);
      }

      const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(
        scrollWidth,
        `${viewport.width} 视口 ${target.path} scrollWidth ${scrollWidth} 应 ≤ ${viewport.width}`,
      ).toBeLessThanOrEqual(viewport.width);
    }
  }

  expect(consoleErrors).toEqual([]);
});
