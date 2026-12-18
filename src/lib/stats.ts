// 统计页（F-006）六维雷达与打卡日历的纯聚合逻辑。
// 所有输入来自 IndexedDB 记录与 curriculum 索引；不依赖 DOM，便于单测。
//
// 六维口径（与 README「学习统计」一致，雷达刻度固定 0–100）：
//   覆盖 = 有任一记录（测验/主观/任务/打卡）的模块数 / 模块总数
//   测验 = 全部有效测验记录的平均得分（记录已是百分制）
//   练习 = 有效主观提交数 / 模块总数（每模块 1 条视为满分，上限 100）
//   任务 = 有任务提交的模块数 / 模块总数（每模块 1 条视为满分）
//   坚持 = 最长连续打卡天数 / 30 天目标（上限 100）
//   深度 = 有任一记录的 deep 模块数 / deep 模块总数
// 旧数据缺少必需字段时跳过该条，并由页面提示「部分历史数据不可读」。
import type { CurriculumIndex } from '../types';

export type RadarKey = 'coverage' | 'quiz' | 'practice' | 'task' | 'streak' | 'depth';

export interface RadarDimension {
  key: RadarKey;
  label: string;
  /** 0–100 整数，雷达与列表共用 */
  value: number;
  /** 口径说明，页面直接展示 */
  detail: string;
}

export interface StatsSnapshot {
  radar: RadarDimension[];
  totalModules: number;
  deepTotal: number;
  engagedModules: number;
  deepEngagedModules: number;
  quizCount: number;
  recentScore: number | null;
  passedModules: number;
  subjectiveCount: number;
  taskCount: number;
  checkinDays: number;
  /** 有效打卡日期（yyyy-MM-dd，升序去重），供打卡日历高亮 */
  checkinDates: string[];
  /** 最长连续打卡天数 */
  streak: number;
  /** 缺字段/格式非法而被跳过的记录条数 */
  skippedRecords: number;
  hasAnyRecord: boolean;
  /** curriculum 是否成功加载；false 时雷达只能全 0 并提示 */
  curriculumLoaded: boolean;
}

export interface StatsInput {
  curriculum: CurriculumIndex | null;
  quizRecords: unknown[];
  subjectives: unknown[];
  taskRecords: unknown[];
  checkins: unknown[];
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

/** 测验记录最小字段（契约 3.3）：module/score/passed/createdAt 缺一即视为旧数据不可读。 */
export function isValidQuizRecord(
  value: unknown,
): value is { module: string; score: number; passed: boolean; createdAt: string } {
  return (
    isRecord(value) &&
    isNonEmptyString(value.module) &&
    typeof value.score === 'number' &&
    Number.isFinite(value.score) &&
    typeof value.passed === 'boolean' &&
    isNonEmptyString(value.createdAt)
  );
}

/** 主观题记录最小字段：module/itemId。 */
export function isValidSubjectiveRecord(value: unknown): value is { module: string; itemId: string } {
  return isRecord(value) && isNonEmptyString(value.module) && isNonEmptyString(value.itemId);
}

/** 任务记录最小字段：module/taskId。 */
export function isValidTaskRecord(value: unknown): value is { module: string; taskId: string } {
  return isRecord(value) && isNonEmptyString(value.module) && isNonEmptyString(value.taskId);
}

/** 打卡记录最小字段：date=yyyy-MM-dd 且 modules 为字符串数组。 */
export function isValidCheckinRecord(value: unknown): value is { date: string; modules: string[] } {
  return (
    isRecord(value) &&
    typeof value.date === 'string' &&
    DATE_RE.test(value.date) &&
    Array.isArray(value.modules) &&
    value.modules.every((item) => typeof item === 'string')
  );
}

function moduleKey(subjectId: string, moduleId: string): string {
  return `${subjectId}/${moduleId}`;
}

function toPercent(numerator: number, denominator: number): number {
  if (denominator <= 0) return 0;
  return Math.round(Math.max(0, Math.min(1, numerator / denominator)) * 100);
}

/** 最长连续打卡天数（日期按 UTC 日历日比较，避免时区/DST 影响）。 */
export function longestStreak(dates: string[]): number {
  const unique = [...new Set(dates.filter((date) => DATE_RE.test(date)))].sort();
  let best = 0;
  let run = 0;
  let previous: number | null = null;
  for (const date of unique) {
    const time = Date.parse(`${date}T00:00:00Z`);
    if (!Number.isFinite(time)) continue;
    run = previous !== null && time - previous === DAY_MS ? run + 1 : 1;
    previous = time;
    best = Math.max(best, run);
  }
  return best;
}

function clampScore(score: number): number {
  return Math.max(0, Math.min(100, score));
}

/**
 * 汇总统计快照。curriculum=null（索引加载失败）时 total=0，覆盖/练习/任务/深度等
 * 依赖索引的维度为 0，curriculumLoaded=false；测验得分与打卡仍按有效记录计算。
 * 记录中的非法/缺字段条目计入 skippedRecords。
 */
export function buildStatsSnapshot(input: StatsInput): StatsSnapshot {
  const curriculum = input.curriculum;
  const totalModules = curriculum
    ? curriculum.subjects.reduce((sum, subject) => sum + subject.modules.length, 0)
    : 0;
  const knownKeys = new Set<string>();
  const deepKeys = new Set<string>();
  if (curriculum) {
    for (const subject of curriculum.subjects) {
      for (const mod of subject.modules) {
        const key = moduleKey(subject.id, mod.id);
        knownKeys.add(key);
        if (mod.depth === 'deep') deepKeys.add(key);
      }
    }
  }

  let skippedRecords = 0;

  // ---- 测验 ----
  const quizzes: Array<{ module: string; score: number; passed: boolean; createdAt: string }> = [];
  for (const record of input.quizRecords) {
    if (isValidQuizRecord(record)) quizzes.push(record);
    else skippedRecords += 1;
  }
  quizzes.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const quizCount = quizzes.length;
  const recentScore = quizCount > 0 ? quizzes[quizCount - 1].score : null;
  const passedModules = new Set(
    quizzes.filter((record) => record.passed && (!curriculum || knownKeys.has(record.module)))
      .map((record) => record.module),
  ).size;
  const quizAverage =
    quizCount > 0
      ? clampScore(quizzes.reduce((sum, record) => sum + record.score, 0) / quizCount)
      : 0;

  // ---- 主观题 ----
  const subjectives: Array<{ module: string; itemId: string }> = [];
  for (const record of input.subjectives) {
    if (isValidSubjectiveRecord(record)) subjectives.push(record);
    else skippedRecords += 1;
  }
  const subjectiveCount = subjectives.length;

  // ---- 任务 ----
  const tasks: Array<{ module: string; taskId: string }> = [];
  for (const record of input.taskRecords) {
    if (isValidTaskRecord(record)) tasks.push(record);
    else skippedRecords += 1;
  }
  const taskCount = tasks.length;

  // ---- 打卡 ----
  const checkins: Array<{ date: string; modules: string[] }> = [];
  for (const record of input.checkins) {
    if (isValidCheckinRecord(record)) checkins.push(record);
    else skippedRecords += 1;
  }
  const checkinDates = [...new Set(checkins.map((record) => record.date))].sort();
  const checkinDays = checkinDates.length;
  const streak = longestStreak(checkinDates);

  // ---- 覆盖 / 深度：任一来源记录过的模块（仅统计 curriculum 内模块） ----
  const engaged = new Set<string>();
  for (const record of quizzes) if (knownKeys.has(record.module)) engaged.add(record.module);
  for (const record of subjectives) if (knownKeys.has(record.module)) engaged.add(record.module);
  for (const record of tasks) if (knownKeys.has(record.module)) engaged.add(record.module);
  for (const record of checkins) {
    for (const module of record.modules) if (knownKeys.has(module)) engaged.add(module);
  }
  const engagedModules = engaged.size;
  const deepEngagedModules = [...engaged].filter((key) => deepKeys.has(key)).length;
  const taskModules = new Set(tasks.map((record) => record.module).filter((key) => knownKeys.has(key)));

  const radar: RadarDimension[] = [
    {
      key: 'coverage',
      label: '覆盖',
      value: toPercent(engagedModules, totalModules),
      detail: `${engagedModules}/${totalModules} 个模块有学习记录`,
    },
    {
      key: 'quiz',
      label: '测验',
      value: Math.round(quizAverage),
      detail: quizCount > 0 ? `${quizCount} 次测验平均 ${Math.round(quizAverage)} 分` : '暂无测验记录',
    },
    {
      key: 'practice',
      label: '练习',
      value: toPercent(subjectiveCount, totalModules),
      detail: `主观题提交 ${subjectiveCount} 条（每模块 1 条视为满分）`,
    },
    {
      key: 'task',
      label: '任务',
      value: toPercent(taskModules.size, totalModules),
      detail: `任务提交 ${taskCount} 条，覆盖 ${taskModules.size}/${totalModules} 个模块`,
    },
    {
      key: 'streak',
      label: '坚持',
      value: toPercent(streak, 30),
      detail: `最长连续打卡 ${streak} 天（30 天目标）`,
    },
    {
      key: 'depth',
      label: '深度',
      value: toPercent(deepEngagedModules, deepKeys.size),
      detail: `${deepEngagedModules}/${deepKeys.size} 个 deep 模块已开始`,
    },
  ];

  return {
    radar,
    totalModules,
    deepTotal: deepKeys.size,
    engagedModules,
    deepEngagedModules,
    quizCount,
    recentScore,
    passedModules,
    subjectiveCount,
    taskCount,
    checkinDays,
    checkinDates,
    streak,
    skippedRecords,
    hasAnyRecord:
      quizCount > 0 || subjectiveCount > 0 || taskCount > 0 || checkinDays > 0,
    curriculumLoaded: curriculum !== null,
  };
}

export interface CalendarCell {
  /** yyyy-MM-dd；占位单元格为 null */
  date: string | null;
  day: number | null;
}

/** 生成以周一为首列的月历（6 行以内），供打卡日历渲染。 */
export function buildMonthGrid(year: number, monthIndex: number): CalendarCell[][] {
  const firstWeekday = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay();
  const leading = (firstWeekday + 6) % 7; // 0=周一 … 6=周日
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const cells: CalendarCell[] = Array.from({ length: leading }, () => ({ date: null, day: null }));
  for (let day = 1; day <= daysInMonth; day += 1) {
    const date = `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    cells.push({ date, day });
  }
  while (cells.length % 7 !== 0) cells.push({ date: null, day: null });
  const weeks: CalendarCell[][] = [];
  for (let index = 0; index < cells.length; index += 7) weeks.push(cells.slice(index, index + 7));
  return weeks;
}
