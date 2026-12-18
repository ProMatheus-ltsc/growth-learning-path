import { test, expect } from '@playwright/test';

// TC-005 / TC-006：学页两栏（节点目录 sticky 230px + 正文卡）与移动端单列堆叠。
const LEARN = '/#/subject/communication/module/c1/learn';

test('learn-two-column: 1280 视口两栏布局、目录 sticky 与节点切换（TC-005）', async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !msg.text().includes('favicon')) {
      consoleErrors.push(msg.text());
    }
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(LEARN);

  const toc = page.getByTestId('node-toc');
  const article = page.getByTestId('node-article');
  await expect(toc).toBeVisible();
  await expect(article).toBeVisible();

  // 两栏：toc 约 240px 且 sticky；article 在其右侧且宽 ≥ 500px
  const tocBox = await toc.boundingBox();
  const articleBox = await article.boundingBox();
  expect(tocBox).not.toBeNull();
  expect(articleBox).not.toBeNull();
  if (tocBox && articleBox) {
    expect(Math.abs(tocBox.width - 240)).toBeLessThanOrEqual(2);
    expect(articleBox.x).toBeGreaterThanOrEqual(tocBox.x + tocBox.width);
    expect(articleBox.width).toBeGreaterThanOrEqual(500);
  }
  const tocPosition = await toc.evaluate((node) => getComputedStyle(node).position);
  expect(tocPosition).toBe('sticky');

  // 顶部计数与 8 个节点条目（初始全部未读）
  await expect(toc).toContainText('节点 0/8');
  const tocItems = toc.locator('ol button');
  await expect(tocItems).toHaveCount(8);
  const itemTexts = await tocItems.allInnerTexts();
  for (const text of itemTexts) {
    expect(text.trim().length).toBeGreaterThan(0);
    expect(text).toMatch(/\d+\s*分钟/);
  }
  await expect(tocItems.nth(0)).toContainText('沟通问题自诊：三张清单');
  await expect(tocItems.nth(0)).toContainText('12 分钟');
  await expect(tocItems.nth(1)).toContainText('加分句：让对方防御先降一格');
  await expect(tocItems.nth(1)).toContainText('15 分钟');

  // 默认节点 1：标题、时长、Markdown 正文、本节点人必须掌握卡与折叠的 AI 协作参考
  const heading = article.locator('h2');
  await expect(heading).toHaveText('1. 沟通问题自诊：三张清单');
  await expect(article).toContainText('12 分钟');
  const markdown = article.locator('.markdown-body').first();
  await expect(markdown).toBeVisible();
  expect((await markdown.innerText()).trim().length).toBeGreaterThan(0);

  const mastery = article.getByTestId('mastery-card');
  await expect(mastery).toBeVisible();
  await expect(mastery).toContainText('本节点人必须掌握');
  const guide = mastery.getByTestId('mastery-guide');
  await expect(guide).toBeVisible();
  const firstGuideText = await guide.innerText();
  expect(firstGuideText.trim().length).toBeGreaterThan(20);
  await expect(mastery.getByTestId('mastery-human-must')).toBeVisible();
  await expect(mastery.getByTestId('mastery-verify')).toBeVisible();
  const aiRef = mastery.getByTestId('ai-collab-reference');
  await expect(aiRef).toContainText('AI 能做什么');
  await expect(aiRef).toContainText('复现提示词');
  await expect(aiRef.getByRole('button', { name: '复制提示词' })).toHaveCount(0);
  await aiRef.locator('summary').click();
  await expect(aiRef.getByRole('button', { name: '复制提示词' })).toBeVisible();

  // 初始未标记已读、首节点上一节点禁用
  await expect(article.getByTestId('node-read-status')).toHaveText('未标记');
  await expect(article.getByTestId('node-unmark')).toHaveCount(0);
  await expect(article.getByTestId('node-prev')).toBeDisabled();
  await expect(article.getByTestId('node-next')).toContainText('标记已读并继续');

  // 标记已读并继续 → 进入节点 2，已读计数变为 1/8
  await article.getByTestId('node-next').click();
  await expect(toc).toContainText('节点 1/8');
  await expect(heading).toHaveText('2. 加分句：让对方防御先降一格');
  await expect(article).toContainText('15 分钟');
  await expect(guide).not.toHaveText(firstGuideText);
  await expect(article.getByTestId('node-read-status')).toHaveText('未标记');
  await expect(article.getByTestId('node-prev')).toBeEnabled();

  // 刷新后默认停在第一个未读节点（节点 2），已读数保持 1/8
  await page.reload();
  await expect(toc).toContainText('节点 1/8');
  await expect(heading).toHaveText('2. 加分句：让对方防御先降一格');
  await expect(article.getByTestId('node-read-status')).toHaveText('未标记');

  // 点回节点 1：已标记读完，可取消已读
  await page.getByTestId('node-toc-item-1').click();
  await expect(toc).toContainText('节点 1/8');
  await expect(heading).toHaveText('1. 沟通问题自诊：三张清单');
  await expect(article.getByTestId('node-read-status')).toHaveText('已标记读完');
  await article.getByTestId('node-unmark').click();
  await expect(toc).toContainText('节点 0/8');
  await expect(article.getByTestId('node-read-status')).toHaveText('未标记');

  // 依次标记全部 8 个节点：8/8、已读完徽标、全部读完横幅与去练入口
  for (let step = 0; step < 8; step += 1) {
    await article.getByTestId('node-next').click();
    await expect(toc).toContainText(`节点 ${step + 1}/8`);
  }
  await expect(toc.getByTestId('toc-all-read')).toBeVisible();
  await expect(article.getByTestId('node-read-status')).toHaveText('已标记读完');
  await expect(article.getByTestId('node-unmark')).toBeVisible();
  await expect(article.getByTestId('node-quiz-link')).toContainText('全部读完，去练');
  await expect(page.getByTestId('all-read-banner')).toContainText('本关全部节点已读完');

  expect(consoleErrors).toEqual([]);
});

test('learn-two-column: 375 视口单列堆叠、无横向滚动与目录切换（TC-006）', async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !msg.text().includes('favicon')) {
      consoleErrors.push(msg.text());
    }
  });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(LEARN);

  const toc = page.getByTestId('node-toc');
  const article = page.getByTestId('node-article');
  await expect(toc).toBeVisible();
  await expect(article).toBeVisible();

  const tocBox = await toc.boundingBox();
  const articleBox = await article.boundingBox();
  expect(tocBox).not.toBeNull();
  expect(articleBox).not.toBeNull();
  if (tocBox && articleBox) {
    // 单列堆叠：正文卡在目录下方，目录占满内容宽（> 300px）
    expect(articleBox.y).toBeGreaterThanOrEqual(tocBox.y + tocBox.height - 1);
    expect(tocBox.width).toBeGreaterThan(300);
  }

  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scrollWidth).toBeLessThanOrEqual(375);

  // 点击目录第 2 个节点 → 标题与内容切换，已读计数不变（切换不等于已读）
  await page.getByTestId('node-toc-item-2').click();
  await expect(article.locator('h2')).toHaveText('2. 加分句：让对方防御先降一格');
  await expect(toc).toContainText('节点 0/8');
  await expect(article.getByTestId('mastery-card').getByTestId('mastery-guide')).toBeVisible();
  const scrollWidthAfter = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scrollWidthAfter).toBeLessThanOrEqual(375);

  expect(consoleErrors).toEqual([]);
});
