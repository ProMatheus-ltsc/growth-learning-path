import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { localDate, seedProgress } from './helpers';

// C-1：统计页六维雷达（覆盖/测验/练习/任务/坚持/深度）+ 打卡日历 + 空态入口。
interface CurriculumModule {
  id: string;
  seq: number;
  depth: string;
}
interface CurriculumSubject {
  id: string;
  modules: CurriculumModule[];
}
interface Curriculum {
  subjects: CurriculumSubject[];
}

const CURRICULUM_PATH = fileURLToPath(
  new URL('../../public/content/growth/curriculum.json', import.meta.url),
);
const curriculum = JSON.parse(readFileSync(CURRICULUM_PATH, 'utf8')) as Curriculum;
const TOTAL_MODULES = curriculum.subjects.reduce((sum, subject) => sum + subject.modules.length, 0);
const DEEP_MODULES = new Set(
  curriculum.subjects.flatMap((subject) =>
    subject.modules
      .filter((mod) => mod.depth === 'deep')
      .map((mod) => `${subject.id}/${mod.id}`),
  ),
);

function percent(numerator: number, denominator: number): number {
  return Math.round((numerator / denominator) * 100);
}

test('stats: 无记录时全 0 并可从空态进入第一个模块', async ({ page }) => {
  await page.goto('/#/stats');
  await expect(page.getByTestId('stats-empty')).toBeVisible();
  await expect(page.getByTestId('stats-empty')).toContainText('开始第一个模块');
  await expect(page.getByTestId('stats-start-first')).toHaveAttribute(
    'href',
    '#/subject/communication/module/c1/learn',
  );

  // 六张数字卡全 0
  await expect(page.getByTestId('stat-quiz-count')).toHaveText('0 次');
  await expect(page.getByTestId('stat-recent-score')).toHaveText('暂无');
  await expect(page.getByTestId('stat-passed-modules')).toHaveText('0 个');
  await expect(page.getByTestId('stat-subjective-count')).toHaveText('0 条');
  await expect(page.getByTestId('stat-task-count')).toHaveText('0 条');
  await expect(page.getByTestId('stat-checkin-days')).toHaveText('0 天');
  await expect(page.getByTestId('stat-path')).toContainText('未选择');

  // 六维雷达全 0，标签顺序固定
  await expect(page.getByTestId('stats-radar')).toBeVisible();
  const labels = await page
    .locator('[data-testid^="radar-item-"]')
    .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-testid')));
  expect(labels).toEqual([
    'radar-item-coverage',
    'radar-item-quiz',
    'radar-item-practice',
    'radar-item-task',
    'radar-item-streak',
    'radar-item-depth',
  ]);
  await expect(page.getByTestId('radar-item-coverage')).toContainText('覆盖');
  await expect(page.getByTestId('radar-value-coverage')).toHaveText('0');
  await expect(page.getByTestId('radar-value-quiz')).toHaveText('0');
  await expect(page.getByTestId('radar-value-practice')).toHaveText('0');
  await expect(page.getByTestId('radar-value-task')).toHaveText('0');
  await expect(page.getByTestId('radar-value-streak')).toHaveText('0');
  await expect(page.getByTestId('radar-value-depth')).toHaveText('0');
  await expect(page.getByTestId('radar-item-quiz')).toContainText('暂无测验记录');
  await expect(page.getByTestId('radar-item-depth')).toContainText(
    `0/${DEEP_MODULES.size} 个 deep 模块已开始`,
  );
  await expect(page.getByTestId('stats-skipped-note')).toHaveCount(0);

  // 当月日历可渲染，今天未打卡
  const now = new Date();
  await expect(page.getByTestId('calendar-label')).toHaveText(
    `${now.getFullYear()} 年 ${now.getMonth() + 1} 月`,
  );
  await expect(page.getByTestId(`checkin-day-${localDate()}`)).toHaveAttribute(
    'data-checked',
    'false',
  );

  // 空态入口跳到第一个模块的学习页
  await page.getByTestId('stats-start-first').click();
  await expect(page).toHaveURL(/#\/subject\/communication\/module\/c1\/learn$/);
  await expect(page.getByTestId('mastery-card')).toBeVisible();
});

test('stats: 聚合六维、跳过旧数据并高亮打卡日历', async ({ page }) => {
  const today = localDate();
  const yesterday = localDate(-1);
  await seedProgress(page, {
    settings: [{ key: 'path', value: 'b' }],
    quizRecords: [
      {
        id: 'quiz-1',
        module: 'communication/c1',
        score: 100,
        passScore: 80,
        passed: true,
        questionIds: ['c1-q1'],
        createdAt: '2026-12-05T08:00:00.000Z',
      },
      {
        id: 'quiz-2',
        module: 'leadership/l1',
        score: 60,
        passScore: 80,
        passed: false,
        questionIds: ['l1-q1'],
        createdAt: '2026-12-06T08:00:00.000Z',
      },
      // 旧版记录缺少 score：应计入「部分历史数据不可读」并跳过
      {
        id: 'legacy-1',
        module: 'communication/c1',
        passed: true,
        questionIds: [],
        createdAt: '2026-11-01T08:00:00.000Z',
      },
    ],
    subjectives: [
      {
        id: 'sub-1',
        module: 'communication/c1',
        itemId: 'c1-s2',
        checkedPoints: [],
        note: '',
        score: 4,
        createdAt: '2026-12-05T09:00:00.000Z',
      },
    ],
    tasksRecords: [
      {
        id: 'task-1',
        module: 'leadership/l1',
        taskId: 'l1-t1',
        deliverables: '',
        createdAt: '2026-12-06T09:00:00.000Z',
      },
    ],
    checkins: [
      { date: yesterday, modules: ['communication/c1'] },
      { date: today, modules: ['leadership/l1'] },
    ],
  });

  await page.goto('/#/stats');
  await expect(page.getByTestId('stats-empty')).toHaveCount(0);
  await expect(page.getByTestId('stats-skipped-note')).toContainText('已跳过 1 条');
  await expect(page.getByTestId('stats-curriculum-warning')).toHaveCount(0);

  // 数字卡
  await expect(page.getByTestId('stat-quiz-count')).toHaveText('2 次');
  await expect(page.getByTestId('stat-recent-score')).toHaveText('60 分');
  await expect(page.getByTestId('stat-passed-modules')).toHaveText('1 个');
  await expect(page.getByTestId('stat-subjective-count')).toHaveText('1 条');
  await expect(page.getByTestId('stat-task-count')).toHaveText('1 条');
  await expect(page.getByTestId('stat-checkin-days')).toHaveText('2 天');
  await expect(page.getByTestId('stat-path')).toContainText('中层管理者');

  // 六维：c1/l1 均参与（各 1 条记录且均为 deep 模块）
  const coverage = percent(2, TOTAL_MODULES);
  const practice = percent(1, TOTAL_MODULES);
  const task = percent(1, TOTAL_MODULES);
  const depth = percent(2, DEEP_MODULES.size);
  await expect(page.getByTestId('radar-value-coverage')).toHaveText(String(coverage));
  await expect(page.getByTestId('radar-value-quiz')).toHaveText('80');
  await expect(page.getByTestId('radar-value-practice')).toHaveText(String(practice));
  await expect(page.getByTestId('radar-value-task')).toHaveText(String(task));
  await expect(page.getByTestId('radar-value-streak')).toHaveText('7');
  await expect(page.getByTestId('radar-value-depth')).toHaveText(String(depth));
  await expect(page.getByTestId('radar-item-coverage')).toContainText(
    `2/${TOTAL_MODULES} 个模块有学习记录`,
  );
  await expect(page.getByTestId('radar-item-quiz')).toContainText('2 次测验平均 80 分');
  await expect(page.getByTestId('radar-item-task')).toContainText(
    `任务提交 1 条，覆盖 1/${TOTAL_MODULES} 个模块`,
  );
  await expect(page.getByTestId('radar-item-streak')).toContainText('最长连续打卡 2 天');
  await expect(page.getByTestId('radar-item-depth')).toContainText(
    `2/${DEEP_MODULES.size} 个 deep 模块已开始`,
  );

  // 打卡日历：今天与前一日均高亮，可翻月
  await expect(page.getByTestId(`checkin-day-${today}`)).toHaveAttribute('data-checked', 'true');
  const now = new Date();
  await expect(page.getByTestId('calendar-label')).toHaveText(
    `${now.getFullYear()} 年 ${now.getMonth() + 1} 月`,
  );
  await page.getByTestId('calendar-prev').click();
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  await expect(page.getByTestId('calendar-label')).toHaveText(
    `${prev.getFullYear()} 年 ${prev.getMonth() + 1} 月`,
  );
  await page.getByTestId('calendar-next').click();
  await page.getByTestId('calendar-next').click();
  const next = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  await expect(page.getByTestId('calendar-label')).toHaveText(
    `${next.getFullYear()} 年 ${next.getMonth() + 1} 月`,
  );
});
