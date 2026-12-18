import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// 题面答案的权威来源：构建期生成物（与页面消费同一份 questions.json）。
// 逐题盲点固定选项无法保证 100 分（多选需全选），因此按当前展示的题 id 反查 answer[]。
const QUESTIONS_PATH = fileURLToPath(
  new URL('../../public/content/growth/communication/c1/questions.json', import.meta.url),
);

interface QuestionFixture {
  id: string;
  answer: number[];
  options: string[];
}

const CHAPTER_COUNT = 10;

test('c1 golden path: home to milestone', async ({ page }, testInfo) => {
  const questions = JSON.parse(readFileSync(QUESTIONS_PATH, 'utf8')) as QuestionFixture[];
  const answerById = new Map(questions.map((question) => [question.id, question.answer] as const));
  const screenshot = async (name: string) => {
    await page.screenshot({ path: `${testInfo.outputDir}/${name}.png`, fullPage: true });
  };

  // 1) 首页：路径选择器可见，选择路径 B 并落库
  await page.goto('/#/');
  await expect(page.getByTestId('home-path-picker')).toBeVisible();
  await expect(page.getByTestId('subject-communication')).toBeVisible();
  await screenshot('01-home');
  await page.getByTestId('path-B').click();
  await expect(page.getByTestId('path-B')).toContainText('已选择');

  // 2) 课题页 → 模块学习页：本节点人必须掌握卡（拓展讲解 + 清单）+ 折叠的 AI 协作参考
  await page.goto('/#/subject/communication');
  await page.getByTestId('module-c1').click();
  const mastery = page.getByTestId('mastery-card');
  await expect(mastery).toHaveCount(1);
  await expect(mastery).toContainText('本节点人必须掌握');
  await expect(mastery.getByTestId('mastery-guide')).toBeVisible();
  await expect(mastery.getByTestId('mastery-human-must')).toBeVisible();
  await expect(mastery.getByTestId('mastery-verify')).toBeVisible();
  const aiRef = mastery.getByTestId('ai-collab-reference');
  await aiRef.locator('summary').click();
  await expect(aiRef.getByRole('button', { name: '复制提示词' })).toBeVisible();
  await screenshot('02-learn-mastery');

  // 2.5) 逐节点标记已读：8 个节点全部读完（「学」条件）
  const toc = page.getByTestId('node-toc');
  await expect(toc).toContainText('节点 0/8');
  for (let step = 0; step < 8; step += 1) {
    await page.getByTestId('node-article').getByTestId('node-next').click();
    await expect(toc).toContainText(`节点 ${step + 1}/8`);
  }
  await expect(page.getByTestId('toc-all-read')).toBeVisible();
  await expect(page.getByTestId('all-read-banner')).toContainText('本关全部节点已读完');
  await expect(page.getByTestId('node-quiz-link')).toContainText('全部读完，去练');
  await page.getByTestId('node-quiz-link').click();
  await expect(page).toHaveURL(/\/subject\/communication\/module\/c1\/quiz$/);

  // 3) 测验：抽 10 题，按当前题 id 反查正确答案逐题全选 → 100 分通过
  await page.getByTestId('quiz-start').click();
  for (let i = 0; i < CHAPTER_COUNT; i += 1) {
    await expect(page.getByTestId('question-id')).toBeVisible();
    const questionId = ((await page.getByTestId('question-id').textContent()) ?? '').trim();
    const answer = answerById.get(questionId);
    expect(answer, `题目 ${questionId} 必须存在于 questions.json`).toBeTruthy();
    expect(answer?.length, `题目 ${questionId} 必须有答案下标`).toBeGreaterThan(0);
    for (const optionIndex of answer ?? []) {
      await page.getByTestId(`option-${optionIndex}`).click();
    }
    await page.getByTestId('next-question').click();
    if (i < CHAPTER_COUNT - 1) {
      await expect(page.getByTestId('question-id')).not.toHaveText(questionId);
    }
  }
  await expect(page.getByTestId('quiz-result')).toBeVisible();
  await expect(page.getByTestId('quiz-result')).toContainText('100');
  await expect(page.getByTestId('quiz-result')).toContainText('通过');
  await screenshot('03-quiz-result');

  // 4) 主观题：展开第一条 → 自评 4 分 → 已保存（写 IndexedDB）
  await page.goto('/#/subject/communication/module/c1/subjective');
  await page.getByTestId('subjective-open').click();
  await page.getByTestId('self-score-4').click();
  await expect(page.getByTestId('subjective-saved')).toBeVisible();
  await screenshot('04-subjective');

  // 5) 实践任务：展开第一条 → 填写交付物 → 提交（写 IndexedDB）
  await page.goto('/#/subject/communication/module/c1/task');
  await page.getByTestId('task-open').click();
  await page.getByTestId('task-submit').fill('完成家庭沟通场景卡与三次复盘');
  await page.getByTestId('task-submit-button').click();
  await expect(page.getByTestId('task-saved')).toBeVisible();
  await screenshot('05-task');

  // 6) 里程碑：8 节点已读、测验 100 ≥ 80、主观 ≥1、任务 ≥1 → 已完成
  await page.goto('/#/subject/communication/module/c1/milestone');
  await expect(page.getByTestId('milestone-status')).toContainText('全部 8 个节点已读');
  await expect(page.getByTestId('milestone-status')).toContainText('已完成');
  await screenshot('06-milestone');
});
