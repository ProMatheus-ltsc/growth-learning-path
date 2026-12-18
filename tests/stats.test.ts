import { describe, it, expect } from 'vitest';
import {
  buildMonthGrid,
  buildStatsSnapshot,
  isValidCheckinRecord,
  isValidQuizRecord,
  longestStreak,
} from '../src/lib/stats';
import type { CurriculumIndex } from '../src/types';

const curriculum: CurriculumIndex = {
  version: '2026-01-01',
  subjects: [
    {
      id: 'communication',
      title: '沟通',
      modules: [
        {
          id: 'c1',
          seq: 1,
          title: '沟通基本功',
          code: 'C1',
          desc: '',
          depth: 'deep',
          aiTier: 'collaborate',
          weight: 1,
          passScore: 80,
          quizDrawSize: 10,
          contentStatus: 'full',
        },
        {
          id: 'c2',
          seq: 2,
          title: '跨部门协作',
          code: 'C2',
          desc: '',
          depth: 'standard',
          aiTier: 'collaborate',
          weight: 1,
          passScore: 80,
          quizDrawSize: 10,
          contentStatus: 'full',
        },
      ],
    },
    {
      id: 'leadership',
      title: '领导力',
      modules: [
        {
          id: 'l1',
          seq: 1,
          title: '领导基本功',
          code: 'L1',
          desc: '',
          depth: 'deep',
          aiTier: 'collaborate',
          weight: 1,
          passScore: 80,
          quizDrawSize: 10,
          contentStatus: 'full',
        },
      ],
    },
  ],
};

const quiz = (overrides: Record<string, unknown> = {}) => ({
  id: 'quiz-1',
  module: 'communication/c1',
  score: 80,
  passScore: 80,
  passed: true,
  questionIds: ['c1-q1'],
  createdAt: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

describe('stats: 六维口径', () => {
  it('无记录时雷达六项全 0，hasAnyRecord=false，标签与顺序固定', () => {
    const snapshot = buildStatsSnapshot({
      curriculum,
      quizRecords: [],
      subjectives: [],
      taskRecords: [],
      checkins: [],
    });
    expect(snapshot.radar.map((dimension) => dimension.label)).toEqual([
      '覆盖',
      '测验',
      '练习',
      '任务',
      '坚持',
      '深度',
    ]);
    expect(snapshot.radar.map((dimension) => dimension.value)).toEqual([0, 0, 0, 0, 0, 0]);
    expect(snapshot.hasAnyRecord).toBe(false);
    expect(snapshot.totalModules).toBe(3);
    expect(snapshot.deepTotal).toBe(2);
    expect(snapshot.skippedRecords).toBe(0);
    expect(snapshot.curriculumLoaded).toBe(true);
  });

  it('覆盖/测验/练习/任务/坚持/深度按契约公式计算', () => {
    const snapshot = buildStatsSnapshot({
      curriculum,
      quizRecords: [
        quiz(),
        quiz({ id: 'quiz-2', score: 60, passed: false, createdAt: '2026-01-02T00:00:00.000Z' }),
        quiz({
          id: 'quiz-3',
          module: 'leadership/l1',
          score: 100,
          createdAt: '2026-01-03T00:00:00.000Z',
        }),
      ],
      subjectives: [
        { module: 'communication/c1', itemId: 'c1-s1' },
      ],
      taskRecords: [{ module: 'communication/c2', taskId: 'c2-t1' }],
      checkins: [
        { date: '2026-01-01', modules: ['communication/c1'] },
        { date: '2026-01-02', modules: ['communication/c2'] },
        { date: '2026-01-04', modules: ['leadership/l1'] },
      ],
    });
    const byKey = Object.fromEntries(snapshot.radar.map((dimension) => [dimension.key, dimension]));
    // 覆盖：c1/c2/l1 均有记录 → 3/3
    expect(byKey.coverage.value).toBe(100);
    expect(byKey.coverage.detail).toBe('3/3 个模块有学习记录');
    // 测验：平均 (80+60+100)/3 = 80；最近得分按 createdAt 取最后一条
    expect(byKey.quiz.value).toBe(80);
    expect(snapshot.recentScore).toBe(100);
    expect(snapshot.quizCount).toBe(3);
    // 练习：1 条主观 / 3 模块 → 33
    expect(byKey.practice.value).toBe(33);
    // 任务：有任务记录的模块 1 个 / 3 → 33
    expect(byKey.task.value).toBe(33);
    // 坚持：最长连续 2 天（1/1、1/2）/ 30 → 7
    expect(byKey.streak.value).toBe(7);
    // 深度：deep 模块 c1/l1 中 2 个已开始 → 2/2
    expect(byKey.depth.value).toBe(100);
    expect(snapshot.engagedModules).toBe(3);
    expect(snapshot.deepEngagedModules).toBe(2);
    expect(snapshot.passedModules).toBe(2);
    expect(snapshot.subjectiveCount).toBe(1);
    expect(snapshot.taskCount).toBe(1);
    expect(snapshot.checkinDays).toBe(3);
    expect(snapshot.checkinDates).toEqual(['2026-01-01', '2026-01-02', '2026-01-04']);
    expect(snapshot.hasAnyRecord).toBe(true);
  });

  it('缺字段/格式非法的旧记录跳过并计入 skippedRecords', () => {
    const snapshot = buildStatsSnapshot({
      curriculum,
      quizRecords: [
        quiz(),
        { id: 'legacy', module: 'communication/c1', passed: true, createdAt: '2026-01-01' },
      ],
      subjectives: [{ module: 'communication/c1' }, { module: 'communication/c1', itemId: 'c1-s1' }],
      taskRecords: [null, { module: 'communication/c1', taskId: 'c1-t1' }],
      checkins: [
        { date: '2026-1-1', modules: ['communication/c1'] },
        { date: '2026-01-02', modules: 'communication/c1' },
        { date: '2026-01-03', modules: ['communication/c1'] },
      ],
    });
    expect(snapshot.skippedRecords).toBe(5);
    expect(snapshot.quizCount).toBe(1);
    expect(snapshot.subjectiveCount).toBe(1);
    expect(snapshot.taskCount).toBe(1);
    expect(snapshot.checkinDays).toBe(1);
  });

  it('已迁出的模块保留历史测验次数，但不参与当前通过数、覆盖和深度', () => {
    const snapshot = buildStatsSnapshot({
      curriculum,
      quizRecords: [quiz({ module: 'investing/i4' })],
      subjectives: [],
      taskRecords: [],
      checkins: [],
    });
    expect(snapshot.quizCount).toBe(1);
    expect(snapshot.passedModules).toBe(0);
    expect(snapshot.engagedModules).toBe(0);
    expect(snapshot.radar.find((dimension) => dimension.key === 'coverage')?.value).toBe(0);
  });

  it('curriculum 加载失败时依赖索引的维度为 0，测验仍按记录计算', () => {
    const snapshot = buildStatsSnapshot({
      curriculum: null,
      quizRecords: [quiz()],
      subjectives: [],
      taskRecords: [],
      checkins: [],
    });
    const byKey = Object.fromEntries(snapshot.radar.map((dimension) => [dimension.key, dimension]));
    expect(snapshot.curriculumLoaded).toBe(false);
    expect(snapshot.totalModules).toBe(0);
    expect(byKey.coverage.value).toBe(0);
    expect(byKey.practice.value).toBe(0);
    expect(byKey.task.value).toBe(0);
    expect(byKey.streak.value).toBe(0);
    expect(byKey.depth.value).toBe(0);
    expect(byKey.quiz.value).toBe(80);
    expect(snapshot.quizCount).toBe(1);
  });
});

describe('stats: 记录校验', () => {
  it('测验记录要求 module/score/passed/createdAt', () => {
    expect(isValidQuizRecord(quiz())).toBe(true);
    expect(isValidQuizRecord({ ...quiz(), score: Number.NaN })).toBe(false);
    expect(isValidQuizRecord({ ...quiz(), passed: undefined })).toBe(false);
    expect(isValidQuizRecord({ ...quiz(), createdAt: '' })).toBe(false);
  });

  it('打卡记录要求 yyyy-MM-dd 日期与字符串数组 modules', () => {
    expect(isValidCheckinRecord({ date: '2026-12-11', modules: [] })).toBe(true);
    expect(isValidCheckinRecord({ date: '2026-12-11', modules: ['a'] })).toBe(true);
    expect(isValidCheckinRecord({ date: '2026-12-1', modules: [] })).toBe(false);
    expect(isValidCheckinRecord({ date: '2026-12-11', modules: [1] })).toBe(false);
    expect(isValidCheckinRecord({ date: '2026-12-11' })).toBe(false);
  });
});

describe('stats: 连续打卡', () => {
  it('空数组为 0，单日为 1', () => {
    expect(longestStreak([])).toBe(0);
    expect(longestStreak(['2026-01-01'])).toBe(1);
  });

  it('取最长连续段并处理重复日期', () => {
    expect(
      longestStreak([
        '2026-01-01',
        '2026-01-02',
        '2026-01-02',
        '2026-01-03',
        '2026-01-05',
        '2026-01-06',
      ]),
    ).toBe(3);
  });

  it('跨年日期连续', () => {
    expect(longestStreak(['2025-12-31', '2026-01-01'])).toBe(2);
  });
});

describe('stats: 打卡月历', () => {
  it('2026-12 以周二开始，31 天，首格为占位', () => {
    const weeks = buildMonthGrid(2026, 11);
    const cells = weeks.flat();
    expect(weeks.every((week) => week.length === 7)).toBe(true);
    expect(cells[0]).toEqual({ date: null, day: null });
    expect(cells[1]).toEqual({ date: '2026-12-01', day: 1 });
    const days = cells.filter((cell) => cell.day !== null);
    expect(days.length).toBe(31);
    expect(days[days.length - 1]).toEqual({ date: '2026-12-31', day: 31 });
  });

  it('日期串补零，占位格补齐整周', () => {
    const cells = buildMonthGrid(2026, 1).flat();
    expect(cells.some((cell) => cell.date === '2026-02-01')).toBe(true);
    expect(cells.length % 7).toBe(0);
  });
});
