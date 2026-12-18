import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { countRecords } from './helpers';

// 节点小测：学页每个节点底部「本节小测」抽 3 道即时判定、换一组、不写进度存储。
const QUESTIONS_PATH = fileURLToPath(
  new URL('../../public/content/growth/communication/c1/questions.json', import.meta.url),
);
const LEARN = '/#/subject/communication/module/c1/learn';

interface QuestionFixture {
  id: string;
  type: 'single' | 'multiple' | 'boolean';
  nodeId?: string;
  answer: number[];
  explanation: string;
}

const questions = JSON.parse(readFileSync(QUESTIONS_PATH, 'utf8')) as QuestionFixture[];

test('node-quiz: 节点底部本节小测即时判定、换一组且不写进度', async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !msg.text().includes('favicon')) {
      consoleErrors.push(msg.text());
    }
  });

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(LEARN);

  const article = page.getByTestId('node-article');
  const quiz = article.getByTestId('node-quiz');
  await expect(quiz).toBeVisible();
  await expect(quiz).toContainText('本节小测');
  await expect(quiz.getByTestId('node-quiz-progress')).toContainText('第 1 / 3 题');

  // 位置：在「本节点人必须掌握」之后、上一节/下一节按钮之前
  const masteryBox = await article.getByTestId('mastery-card').boundingBox();
  const quizBox = await quiz.boundingBox();
  const prevBox = await article.getByTestId('node-prev').boundingBox();
  expect(masteryBox).not.toBeNull();
  expect(quizBox).not.toBeNull();
  expect(prevBox).not.toBeNull();
  if (masteryBox && quizBox && prevBox) {
    expect(quizBox.y).toBeGreaterThanOrEqual(masteryBox.y + masteryBox.height - 1);
    expect(prevBox.y).toBeGreaterThanOrEqual(quizBox.y + quizBox.height - 1);
  }

  // 逐题作答：按题 id 反查答案（多选全选后点确认）
  const firstGroupIds: string[] = [];
  for (let i = 0; i < 3; i += 1) {
    const questionEl = quiz.getByTestId('node-quiz-question');
    const qid = (await questionEl.getAttribute('data-question-id')) ?? '';
    const question = questions.find((item) => item.id === qid);
    expect(question, `题目 ${qid} 应存在于 c1 questions.json`).toBeTruthy();
    expect(question?.nodeId, `节点 1 的题 ${qid} 应归属 c1-n1`).toBe('c1-n1');
    firstGroupIds.push(qid);

    for (const optionIndex of question?.answer ?? []) {
      await quiz.getByTestId(`node-quiz-option-${optionIndex}`).click();
    }
    if (question?.type === 'multiple') {
      await expect(quiz.getByTestId('node-quiz-feedback')).toHaveCount(0);
      await quiz.getByTestId('node-quiz-confirm').click();
    }
    const feedback = quiz.getByTestId('node-quiz-feedback');
    await expect(feedback).toBeVisible();
    await expect(feedback).toContainText('回答正确');
    await expect(feedback).toContainText('正确答案：');
    await expect(feedback).toContainText('解析：');

    if (i < 2) {
      await quiz.getByTestId('node-quiz-next').click();
      await expect(questionEl).not.toHaveAttribute('data-question-id', qid);
    }
  }
  await expect(quiz.getByTestId('node-quiz-score')).toContainText('3 / 3');
  await expect(quiz.getByTestId('node-quiz-restart')).toBeVisible();

  // 换一组：回到第 1 / 3 题，清空反馈；题库大于 3 道时新题不重复上一组
  await quiz.getByTestId('node-quiz-restart').click();
  await expect(quiz.getByTestId('node-quiz-progress')).toContainText('第 1 / 3 题');
  await expect(quiz.getByTestId('node-quiz-feedback')).toHaveCount(0);
  const restartedId =
    (await quiz.getByTestId('node-quiz-question').getAttribute('data-question-id')) ?? '';
  const nodePool = questions.filter((item) => item.nodeId === 'c1-n1');
  if (nodePool.length > 3) {
    expect(firstGroupIds).not.toContain(restartedId);
  }

  // 只做节点小测不改变进度：不写 quizRecords、不标记节点已读
  await expect(page.getByTestId('node-toc')).toContainText('节点 0/8');
  expect(await countRecords(page, 'quizRecords')).toBe(0);
  expect(await countRecords(page, 'subjectives')).toBe(0);
  expect(await countRecords(page, 'tasksRecords')).toBe(0);

  // 切换节点：小测随节点重置并只出该节点的题
  await page.getByTestId('node-toc-item-2').click();
  await expect(article.locator('h2')).toHaveText('2. 加分句：让对方防御先降一格');
  await expect(quiz.getByTestId('node-quiz-progress')).toContainText('第 1 / 3 题');
  await expect(quiz.getByTestId('node-quiz-feedback')).toHaveCount(0);
  const node2Qid =
    (await quiz.getByTestId('node-quiz-question').getAttribute('data-question-id')) ?? '';
  expect(questions.find((item) => item.id === node2Qid)?.nodeId).toBe('c1-n2');

  expect(consoleErrors).toEqual([]);
});
