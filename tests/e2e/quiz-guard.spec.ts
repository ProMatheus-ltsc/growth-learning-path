import { test, expect, type Page } from '@playwright/test';
import { countRecords } from './helpers';

// M-4：题库为空/全部无效时禁止开始测验；题库不足时提示实际抽题数；
// 上一卷覆盖全题库时回退完整题库重抽，绝不进入空卷。
const QUESTIONS_ROUTE = '**/content/growth/communication/c1/questions.json';

function makeQuestion(id: string): Record<string, unknown> {
  return {
    id,
    type: 'single',
    stem: `测试题干 ${id}`,
    options: ['选项 A', '选项 B', '选项 C'],
    answer: [0],
    explanation: '测试解析',
    aiTier: 'collaborate',
    difficulty: 1,
  };
}

async function answerAll(page: Page, total: number): Promise<void> {
  for (let i = 0; i < total; i += 1) {
    await expect(page.getByTestId('question-id')).toBeVisible();
    await page.getByTestId('option-0').click();
    await page.getByTestId('next-question').click();
  }
  await expect(page.getByTestId('quiz-result')).toBeVisible();
  await expect(page.getByTestId('quiz-result')).toContainText('得分：100 分');
}

test('quiz guard: 空题库禁用开始并提示', async ({ page }) => {
  await page.route(QUESTIONS_ROUTE, (route) =>
    route.fulfill({ contentType: 'application/json', body: '[]' }),
  );
  await page.goto('/#/subject/communication/module/c1/quiz');
  await expect(page.getByTestId('quiz-pool-empty')).toBeVisible();
  await expect(page.getByTestId('quiz-pool-empty')).toContainText('题库为空或全部题目无效');
  await expect(page.getByTestId('quiz-start')).toBeDisabled();
});

test('quiz guard: 全部题目无效时禁用开始并 console.warn', async ({ page }) => {
  const warnings: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'warning') warnings.push(message.text());
  });
  await page.route(QUESTIONS_ROUTE, (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify([
        {
          id: 'bad-1',
          type: 'single',
          stem: '选项不足且答案越界',
          options: ['唯一选项'],
          answer: [5],
          explanation: '测试解析',
          aiTier: 'human',
          difficulty: 1,
        },
        { id: 'bad-2', type: 'essay', stem: '非法题型', options: ['A', 'B'], answer: [0] },
      ]),
    }),
  );
  await page.goto('/#/subject/communication/module/c1/quiz');
  await expect(page.getByTestId('quiz-pool-empty')).toBeVisible();
  await expect(page.getByTestId('quiz-start')).toBeDisabled();
  await expect
    .poll(() => warnings.join('\n'))
    .toContain('[quiz] 跳过无效题目 bad-1：选项不足 2 个（1）');
  await expect.poll(() => warnings.join('\n')).toContain('[quiz] 跳过无效题目 bad-2：type 非法');
});

test('quiz guard: 题库不足提示抽题数，完成后回退完整题库', async ({ page }) => {
  const pool = ['tq-1', 'tq-2', 'tq-3'].map(makeQuestion);
  await page.route(QUESTIONS_ROUTE, (route) =>
    route.fulfill({ contentType: 'application/json', body: JSON.stringify(pool) }),
  );
  await page.goto('/#/subject/communication/module/c1/quiz');
  await expect(page.getByTestId('quiz-pool-note')).toHaveText('题库不足，本次抽题 3 道。');
  await page.getByTestId('quiz-start').click();
  await expect(page.getByTestId('quiz-draw-notice')).toHaveText('题库不足，本次抽题 3 道。');
  await answerAll(page, 3);

  // 等成绩落库后再开下一卷：上一卷已覆盖全题库 → 回退完整题库
  await expect.poll(() => countRecords(page, 'quizRecords')).toBe(1);
  await page.getByRole('button', { name: '再测一次' }).click();
  await expect(
    page.getByText('上一卷已覆盖全题库，开始后将回退完整题库重抽。'),
  ).toBeVisible();
  await page.getByTestId('quiz-start').click();
  await expect(page.getByTestId('quiz-draw-notice')).toHaveText(
    '上一卷已覆盖全题库，本轮回退完整题库重抽。',
  );
  await answerAll(page, 3);
});
