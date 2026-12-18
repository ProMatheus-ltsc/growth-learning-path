import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { countRecords } from './helpers';

// TC-005：路径 B + communication/c1 连续两次抽卷（题目 id 无交集）、主观题自评、任务提交、
// 里程碑达标后导出进度文件，重置后再导入，记录数与统计数字不变。
const QUESTIONS_PATH = fileURLToPath(
  new URL('../../public/content/growth/communication/c1/questions.json', import.meta.url),
);
const DRAW_SIZE = 10;

interface QuestionFixture {
  id: string;
  answer: number[];
}

async function playQuiz(page: Page, answerById: Map<string, number[]>): Promise<string[]> {
  await page.getByTestId('quiz-start').click();
  const ids: string[] = [];
  for (let i = 0; i < DRAW_SIZE; i += 1) {
    await expect(page.getByTestId('question-id')).toBeVisible();
    const questionId = ((await page.getByTestId('question-id').textContent()) ?? '').trim();
    ids.push(questionId);
    const answer = answerById.get(questionId);
    expect(answer, `题目 ${questionId} 必须存在于 questions.json`).toBeTruthy();
    expect(answer?.length ?? 0).toBeGreaterThan(0);
    for (const optionIndex of answer ?? []) {
      await page.getByTestId(`option-${optionIndex}`).click();
    }
    await page.getByTestId('next-question').click();
  }
  await expect(page.getByTestId('quiz-result')).toBeVisible();
  await expect(page.getByTestId('quiz-result')).toContainText('100');
  await expect(page.getByTestId('quiz-result')).toContainText('通过');
  return ids;
}

test('progress roundtrip: 两卷无交集 → 五环节达标 → 导出/重置/导入后统计不变', async ({ page }, testInfo) => {
  const questions = JSON.parse(readFileSync(QUESTIONS_PATH, 'utf8')) as QuestionFixture[];
  const answerById = new Map(questions.map((question) => [question.id, question.answer] as const));

  // 1) 首页选择路径 B
  await page.goto('/#/');
  await page.getByTestId('path-B').click();
  await expect(page.getByTestId('path-B')).toContainText('已选择');

  // 2) 学习页：逐节点标记已读（8/8），里程碑「学」条件才有记录
  await page.goto('/#/subject/communication/module/c1/learn');
  await expect(page.getByTestId('mastery-card')).toBeVisible();
  const toc = page.getByTestId('node-toc');
  await expect(toc).toContainText('节点 0/8');
  for (let step = 0; step < 8; step += 1) {
    await page.getByTestId('node-article').getByTestId('node-next').click();
    await expect(toc).toContainText(`节点 ${step + 1}/8`);
  }
  await expect(page.getByTestId('all-read-banner')).toBeVisible();

  // 3) 第一张卷：10 题全对
  await page.goto('/#/subject/communication/module/c1/quiz');
  const firstIds = await playQuiz(page, answerById);
  expect(firstIds).toHaveLength(DRAW_SIZE);
  expect(new Set(firstIds).size).toBe(DRAW_SIZE);

  // 4) 第二张卷：排除了上一卷 10 题，题目 id 与第一卷无交集
  await page.getByRole('button', { name: '再测一次' }).click();
  await expect(page.getByTestId('quiz-start')).toBeVisible();
  const secondIds = await playQuiz(page, answerById);
  expect(secondIds).toHaveLength(DRAW_SIZE);
  expect(new Set(secondIds).size).toBe(DRAW_SIZE);
  const firstSet = new Set(firstIds);
  expect(secondIds.filter((id) => firstSet.has(id))).toEqual([]);

  // 5) 主观题自评 4 分 + 任务提交
  await page.goto('/#/subject/communication/module/c1/subjective');
  await page.getByTestId('subjective-open').click();
  await page.getByTestId('self-score-4').click();
  await expect(page.getByTestId('subjective-saved')).toBeVisible();

  await page.goto('/#/subject/communication/module/c1/task');
  await page.getByTestId('task-open').click();
  await page.getByTestId('task-submit').fill('完成家庭沟通场景卡与三次复盘');
  await page.getByTestId('task-submit-button').click();
  await expect(page.getByTestId('task-saved')).toBeVisible();

  // 6) 里程碑：8 节点已读、测验 ≥ 80、主观 ≥ 1、任务 ≥ 1，五环节均已完成
  await page.goto('/#/subject/communication/module/c1/milestone');
  await expect(page.getByTestId('milestone-status')).toContainText('全部 8 个节点已读');
  await expect(page.getByTestId('milestone-status')).toContainText('已完成');
  await expect(page.getByTestId('milestone-status')).toContainText('测验最高 100 分');
  await expect(page.locator('section')).toContainText('全部节点已读（8/8）');
  await expect(page.locator('section')).toContainText('已提交 1 条');
  await expect(page.locator('section')).toContainText('已达成');

  // 7) 统计快照（打卡写入是异步的，用 toPass 重载直至落库）
  await expect(async () => {
    await page.goto('/#/stats');
    await expect(page.getByTestId('stat-quiz-count')).toHaveText('2 次');
    await expect(page.getByTestId('stat-checkin-days')).toHaveText('1 天');
  }).toPass({ timeout: 10_000 });
  await expect(page.getByTestId('stat-recent-score')).toHaveText('100 分');
  await expect(page.getByTestId('stat-passed-modules')).toHaveText('1 个');
  await expect(page.getByTestId('stat-subjective-count')).toHaveText('1 条');
  await expect(page.getByTestId('stat-task-count')).toHaveText('1 条');
  await expect(page.getByTestId('stat-path')).toContainText('中层管理者');

  const snapshot = async () => ({
    quizCount: await page.getByTestId('stat-quiz-count').textContent(),
    recentScore: await page.getByTestId('stat-recent-score').textContent(),
    passedModules: await page.getByTestId('stat-passed-modules').textContent(),
    subjectiveCount: await page.getByTestId('stat-subjective-count').textContent(),
    taskCount: await page.getByTestId('stat-task-count').textContent(),
    checkinDays: await page.getByTestId('stat-checkin-days').textContent(),
    path: await page.getByTestId('stat-path').textContent(),
  });
  const before = await snapshot();

  // 8) 导出进度文件
  await page.goto('/#/settings');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('settings-export').click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^growth-progress-\d{8}\.json$/);
  const exportPath = testInfo.outputPath('growth-progress.json');
  await download.saveAs(exportPath);
  await expect(page.getByTestId('settings-export-status')).toContainText('已导出');
  const exported = JSON.parse(readFileSync(exportPath, 'utf8')) as {
    schemaVersion: number;
    tables: {
      settings: Array<{ key: string; value: unknown }>;
      quizRecords: unknown[];
      subjectives: unknown[];
      tasksRecords: unknown[];
      checkins: unknown[];
    };
  };
  expect(exported.schemaVersion).toBe(2);
  expect(exported.tables.quizRecords).toHaveLength(2);
  expect(exported.tables.subjectives).toHaveLength(1);
  expect(exported.tables.tasksRecords).toHaveLength(1);
  expect(exported.tables.checkins).toHaveLength(1);
  expect(exported.tables.settings).toContainEqual({ key: 'path', value: 'b' });
  expect(exported.tables.settings).toContainEqual({
    key: 'readNodes:communication/c1',
    value: ['c1-n1', 'c1-n2', 'c1-n3', 'c1-n4', 'c1-n5', 'c1-n6', 'c1-n7', 'c1-n8'],
  });

  // 9) 重置：确认弹窗取消不写数据；确认后学习数据清零、设置保留
  await page.getByTestId('settings-reset').click();
  const dialog = page.getByRole('dialog', { name: '重置学习数据' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('确认清空全部学习记录？设置会保留。');
  await dialog.getByRole('button', { name: '取消' }).click();
  await expect(dialog).toHaveCount(0);
  expect(await countRecords(page, 'quizRecords')).toBe(2);

  await page.getByTestId('settings-reset').click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: '确认重置' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId('settings-reset-status')).toContainText('已重置学习数据');
  await page.goto('/#/stats');
  await expect(page.getByTestId('stat-quiz-count')).toHaveText('0 次');
  await expect(page.getByTestId('stat-recent-score')).toHaveText('暂无');
  await expect(page.getByTestId('stat-passed-modules')).toHaveText('0 个');
  await expect(page.getByTestId('stat-subjective-count')).toHaveText('0 条');
  await expect(page.getByTestId('stat-task-count')).toHaveText('0 条');
  await expect(page.getByTestId('stat-checkin-days')).toHaveText('0 天');
  await expect(page.getByTestId('stat-path')).toContainText('中层管理者');

  // 重置也清空节点已读
  await page.goto('/#/subject/communication/module/c1/learn');
  await expect(page.getByTestId('node-toc')).toContainText('节点 0/8');
  await expect(page.getByTestId('all-read-banner')).toHaveCount(0);

  // 10) 导入导出文件：记录数与统计数字恢复到导出前
  await page.goto('/#/settings');
  await page.getByTestId('settings-import-file').setInputFiles(exportPath);
  await page.getByTestId('settings-import-mode').selectOption('merge');
  await page.getByTestId('settings-import').click();
  await expect(page.getByTestId('settings-import-status')).toContainText('导入成功');
  await expect(page.getByTestId('settings-import-status')).toContainText('测验 2 条');

  // 节点已读随 settings 恢复
  await page.goto('/#/subject/communication/module/c1/learn');
  await expect(page.getByTestId('node-toc')).toContainText('节点 8/8');
  await expect(page.getByTestId('all-read-banner')).toBeVisible();

  await page.goto('/#/stats');
  await expect(page.getByTestId('stat-quiz-count')).toHaveText('2 次');
  await expect(page.getByTestId('stat-recent-score')).toHaveText('100 分');
  await expect(page.getByTestId('stat-passed-modules')).toHaveText('1 个');
  await expect(page.getByTestId('stat-subjective-count')).toHaveText('1 条');
  await expect(page.getByTestId('stat-task-count')).toHaveText('1 条');
  await expect(page.getByTestId('stat-checkin-days')).toHaveText('1 天');
  const after = await snapshot();
  expect(after).toEqual(before);
});
