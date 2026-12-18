import { describe, it, expect } from 'vitest';
import {
  DB_NAME,
  DB_VERSION,
  PROGRESS_SCHEMA_VERSION,
  createProgressStore,
  parseProgressExport,
} from '../src/storage';

// Node 环境没有 indexedDB：createProgressStore 必须整体走内存降级，且 API 与浏览器一致。
describe('storage: IndexedDB 不可用时内存降级', () => {
  it('DB 常量与契约一致（DB_VERSION === 1）', () => {
    expect(typeof indexedDB).toBe('undefined');
    expect(DB_NAME).toBe('growth-learning-path');
    expect(DB_VERSION).toBe(1);
  });

  it('setting 读写：未设置返回 undefined，覆盖后返回最新值', async () => {
    const store = createProgressStore();
    expect(await store.getSetting('path')).toBeUndefined();
    await store.setSetting('path', 'b');
    expect(await store.getSetting('path')).toBe('b');
    await store.setSetting('path', 'c');
    expect(await store.getSetting('path')).toBe('c');
  });

  it('quiz 记录含最小字段，且可按模块过滤', async () => {
    const store = createProgressStore();
    await store.addQuizRecord({
      module: 'communication/c1',
      score: 100,
      passScore: 80,
      passed: true,
      questionIds: ['c1-q1', 'c1-q2'],
      createdAt: '2026-12-10T00:00:01.000Z',
    });
    await store.addQuizRecord({
      module: 'communication/c2',
      score: 60,
      passScore: 80,
      passed: false,
      questionIds: ['c2-q1'],
      createdAt: '2026-12-10T00:00:02.000Z',
    });
    const all = await store.listQuizRecords();
    expect(all).toHaveLength(2);
    expect(all[0].id).toBeTruthy();
    expect(all[0].createdAt).toBeTruthy();
    const c1 = await store.listQuizRecords('communication/c1');
    expect(c1).toHaveLength(1);
    expect(c1[0].score).toBe(100);
    expect(c1[0].passed).toBe(true);
    expect(c1[0].questionIds).toEqual(['c1-q1', 'c1-q2']);
  });

  it('主观题记录含 score/checkedPoints/note，且可按模块过滤', async () => {
    const store = createProgressStore();
    await store.addSubjective({
      module: 'communication/c1',
      itemId: 'c1-s1',
      checkedPoints: ['先描述事实', '再表达影响'],
      note: '家庭场景练习',
      score: 4,
      createdAt: '2026-12-10T00:00:03.000Z',
    });
    await store.addSubjective({
      module: 'communication/c3',
      itemId: 'c3-s1',
      checkedPoints: [],
      note: '',
      score: 3,
      createdAt: '2026-12-10T00:00:04.000Z',
    });
    const c1 = await store.listSubjectives('communication/c1');
    expect(c1).toHaveLength(1);
    expect(c1[0].itemId).toBe('c1-s1');
    expect(c1[0].score).toBe(4);
    expect(c1[0].checkedPoints).toHaveLength(2);
    expect((await store.listSubjectives()).length).toBe(2);
  });

  it('任务记录含 deliverables 文本，且可按模块过滤', async () => {
    const store = createProgressStore();
    await store.addTaskRecord({
      module: 'communication/c1',
      taskId: 'c1-t1',
      deliverables: '完成家庭沟通场景卡与三次复盘',
      createdAt: '2026-12-10T00:00:05.000Z',
    });
    const c1 = await store.listTasksRecords('communication/c1');
    expect(c1).toHaveLength(1);
    expect(c1[0].taskId).toBe('c1-t1');
    expect(c1[0].deliverables).toContain('三次复盘');
    expect(await store.listTasksRecords('communication/c9')).toEqual([]);
  });

  it('打卡按日期合并模块，不重复', async () => {
    const store = createProgressStore();
    await store.addCheckin('2026-12-10', 'communication/c1');
    await store.addCheckin('2026-12-10', 'communication/c1');
    await store.addCheckin('2026-12-10', 'communication/c2');
    await store.addCheckin('2026-12-11', 'communication/c1');
    const checkins = await store.listCheckins();
    expect(checkins).toHaveLength(2);
    const day1 = checkins.find((item) => item.date === '2026-12-10');
    expect(day1?.modules.sort()).toEqual(['communication/c1', 'communication/c2']);
  });

  it('节点已读：按模块隔离、幂等追加、可取消，取消最后一个后键被清除', async () => {
    const store = createProgressStore();
    expect(await store.listReadNodes('communication/c1')).toEqual([]);
    expect(await store.markNodeRead('communication/c1', 'c1-n1')).toEqual(['c1-n1']);
    expect(await store.markNodeRead('communication/c1', 'c1-n1')).toEqual(['c1-n1']);
    expect(await store.markNodeRead('communication/c1', 'c1-n2')).toEqual(['c1-n1', 'c1-n2']);
    expect(await store.listReadNodes('communication/c2')).toEqual([]);
    expect(await store.getSetting('readNodes:communication/c1')).toEqual(['c1-n1', 'c1-n2']);
    expect(await store.unmarkNodeRead('communication/c1', 'c1-n1')).toEqual(['c1-n2']);
    expect(await store.unmarkNodeRead('communication/c1', 'c1-n2')).toEqual([]);
    expect(await store.getSetting('readNodes:communication/c1')).toBeUndefined();
  });
});

async function seed(store) {
  await store.setSetting('path', 'b');
  await store.addQuizRecord({
    id: 'quiz-1',
    module: 'communication/c1',
    score: 100,
    passScore: 80,
    passed: true,
    questionIds: ['c1-q1', 'c1-q2'],
    createdAt: '2026-12-10T00:00:01.000Z',
  });
  await store.addSubjective({
    id: 'subjective-1',
    module: 'communication/c1',
    itemId: 'c1-s1',
    checkedPoints: ['先描述事实'],
    note: '练习',
    score: 4,
    createdAt: '2026-12-10T00:00:02.000Z',
  });
  await store.addTaskRecord({
    id: 'task-1',
    module: 'communication/c1',
    taskId: 'c1-t1',
    deliverables: '场景卡',
    createdAt: '2026-12-10T00:00:03.000Z',
  });
  await store.addCheckin('2026-12-10', 'communication/c1');
}

// 导出/导入/重置（契约 3.3 / F-011）：Node 环境同样走内存后端，行为与浏览器端一致。
describe('storage: 进度导出 / 导入 / 重置', () => {
  it('exportAll 输出 schemaVersion=2、ISO exportedAt 与五张表', async () => {
    const store = createProgressStore();
    await seed(store);
    const data = await store.exportAll();
    expect(data.schemaVersion).toBe(PROGRESS_SCHEMA_VERSION);
    expect(data.schemaVersion).toBe(2);
    expect(Number.isNaN(Date.parse(data.exportedAt))).toBe(false);
    expect(Object.keys(data.tables).sort()).toEqual(
      ['checkins', 'quizRecords', 'settings', 'subjectives', 'tasksRecords'].sort(),
    );
    expect(data.tables.settings).toEqual([{ key: 'path', value: 'b' }]);
    expect(data.tables.quizRecords).toHaveLength(1);
    expect(data.tables.subjectives).toHaveLength(1);
    expect(data.tables.tasksRecords).toHaveLength(1);
    expect(data.tables.checkins).toHaveLength(1);
    expect(data.partial).toBeUndefined();
    expect(data.failedTables).toBeUndefined();
  });

  it('导出→导入往返：merge 模式重复导入不产生重复记录', async () => {
    const source = createProgressStore();
    await seed(source);
    const exported = JSON.parse(JSON.stringify(await source.exportAll()));

    const target = createProgressStore();
    const summary = await target.importAll(exported, 'merge');
    expect(summary).toEqual({
      mode: 'merge',
      settings: 1,
      quizRecords: 1,
      subjectives: 1,
      tasksRecords: 1,
      checkins: 1,
    });
    expect(await target.getSetting('path')).toBe('b');
    expect(await target.listQuizRecords()).toHaveLength(1);
    expect(await target.listSubjectives()).toHaveLength(1);
    expect(await target.listTasksRecords()).toHaveLength(1);
    expect(await target.listCheckins()).toHaveLength(1);

    // 再导入一次：按 id/key/date upsert，数量不变
    await target.importAll(exported, 'merge');
    expect(await target.listQuizRecords()).toHaveLength(1);
    expect(await target.listSubjectives()).toHaveLength(1);
    expect(await target.listTasksRecords()).toHaveLength(1);
    expect(await target.listCheckins()).toHaveLength(1);
  });

  it('merge 保留既有记录并追加新记录', async () => {
    const target = createProgressStore();
    await target.addQuizRecord({
      id: 'quiz-existing',
      module: 'communication/c2',
      score: 60,
      passScore: 80,
      passed: false,
      questionIds: ['c2-q1'],
      createdAt: '2026-12-09T00:00:00.000Z',
    });
    const source = createProgressStore();
    await seed(source);
    await target.importAll(await source.exportAll(), 'merge');
    expect(await target.listQuizRecords()).toHaveLength(2);
  });

  it('overwrite 模式先清空数据表再写入（设置也按导入文件覆盖）', async () => {
    const target = createProgressStore();
    await target.setSetting('path', 'a');
    await target.setSetting('lastModule', 'communication/c2');
    await target.addQuizRecord({
      id: 'quiz-old',
      module: 'communication/c2',
      score: 60,
      passScore: 80,
      passed: false,
      questionIds: ['c2-q1'],
      createdAt: '2026-12-09T00:00:00.000Z',
    });

    const source = createProgressStore();
    await seed(source);
    const summary = await target.importAll(await source.exportAll(), 'overwrite');
    expect(summary.mode).toBe('overwrite');
    const quizzes = await target.listQuizRecords();
    expect(quizzes.map((item) => item.id)).toEqual(['quiz-1']);
    expect(await target.getSetting('path')).toBe('b');
    expect(await target.getSetting('lastModule')).toBeUndefined();
  });

  it('resetProgress 清空学习数据但保留设置', async () => {
    const store = createProgressStore();
    await seed(store);
    await store.resetProgress();
    expect(await store.listQuizRecords()).toEqual([]);
    expect(await store.listSubjectives()).toEqual([]);
    expect(await store.listTasksRecords()).toEqual([]);
    expect(await store.listCheckins()).toEqual([]);
    expect(await store.getSetting('path')).toBe('b');
  });

  it('已读节点随 settings 导出/导入往返，resetProgress 清空已读但保留其他设置', async () => {
    const source = createProgressStore();
    await seed(source);
    await source.markNodeRead('communication/c1', 'c1-n1');
    await source.markNodeRead('communication/c1', 'c1-n2');
    const exported = JSON.parse(JSON.stringify(await source.exportAll()));
    expect(exported.tables.settings).toContainEqual({
      key: 'readNodes:communication/c1',
      value: ['c1-n1', 'c1-n2'],
    });

    const target = createProgressStore();
    await target.importAll(exported, 'overwrite');
    expect(await target.listReadNodes('communication/c1')).toEqual(['c1-n1', 'c1-n2']);

    await target.resetProgress();
    expect(await target.listReadNodes('communication/c1')).toEqual([]);
    expect(await target.getSetting('readNodes:communication/c1')).toBeUndefined();
    expect(await target.getSetting('path')).toBe('b');
  });

  it('parseProgressExport 拒绝不支持的 schemaVersion 与缺失字段', async () => {
    const store = createProgressStore();
    await seed(store);
    const exported = await store.exportAll();

    expect(() => parseProgressExport({ ...exported, schemaVersion: 99 })).toThrow(/schemaVersion/);
    expect(() => parseProgressExport({ ...exported, tables: undefined })).toThrow(/tables/);
    expect(() =>
      parseProgressExport({
        ...exported,
        tables: { ...exported.tables, quizRecords: [{ id: 'x', module: 'm' }] },
      }),
    ).toThrow(/quizRecords\[0\]/);
    expect(() =>
      parseProgressExport({
        ...exported,
        tables: { ...exported.tables, checkins: [{ date: '2026-12-10', modules: 'bad' }] },
      }),
    ).toThrow(/checkins\[0\]\.modules/);
    expect(() => parseProgressExport(null)).toThrow(/根节点/);
  });

  it('非法导入数据不会破坏现有数据', async () => {
    const store = createProgressStore();
    await seed(store);
    const before = await store.exportAll();
    await expect(
      store.importAll({ schemaVersion: 1, exportedAt: 'x', tables: { settings: [] } }, 'overwrite'),
    ).rejects.toThrow(/导入文件无效/);
    const after = await store.exportAll();
    expect(after.tables.quizRecords).toHaveLength(before.tables.quizRecords.length);
    expect(after.tables.settings).toEqual(before.tables.settings);
  });
});
