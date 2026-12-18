import { describe, expect, it } from 'vitest';
import {
  LEGACY_MODULE_KEYS,
  READ_NODE_MIGRATION_MAP,
  migrateProgress,
} from '../src/lib/progressMigration';
import {
  PROGRESS_SCHEMA_VERSION,
  createProgressStore,
  parseProgressExport,
} from '../src/storage';
import type { ProgressTables } from '../src/storage';

function emptyTables(): ProgressTables {
  return { settings: [], quizRecords: [], subjectives: [], tasksRecords: [], checkins: [] };
}

function settingValue(tables: ProgressTables, key: string): unknown {
  return tables.settings.find((item) => item.key === key)?.value;
}

function expectIds(actual: unknown, expected: string[]): void {
  expect(Array.isArray(actual)).toBe(true);
  const ids = actual as string[];
  expect(new Set(ids)).toEqual(new Set(expected));
  expect(ids.length).toBe(expected.length);
}

describe('progressMigration: READ_NODE_MIGRATION_MAP', () => {
  it('覆盖 6 个旧模块，量化投研归档但不映射到成长课程', () => {
    expect(LEGACY_MODULE_KEYS).toEqual([
      'communication/c4',
      'communication/c5',
      'leadership/l3',
      'family/f2',
      'family/f4',
      'investing/i4',
    ]);
    expect(
      LEGACY_MODULE_KEYS.map((key) => Object.keys(READ_NODE_MIGRATION_MAP[key]).length),
    ).toEqual([6, 6, 6, 6, 6, 0]);
  });

  it('leadership/l3 与 communication/c4 合并为 l3 的 10 个节点', () => {
    const tables = emptyTables();
    tables.settings.push(
      { key: 'readNodes:leadership/l3', value: ['l3-n1', 'l3-n4'] },
      { key: 'readNodes:communication/c4', value: ['c4-n1', 'c4-n2', 'c4-n4'] },
    );
    const result = migrateProgress(tables);
    expect(result.changed).toBe(true);
    expectIds(settingValue(result.tables, 'readNodes:leadership/l3'), ['l3-n1', 'l3-n7', 'l3-n3', 'l3-n5']);
    expect(settingValue(result.tables, 'readNodes:communication/c4')).toBeUndefined();
    expect(settingValue(result.tables, 'progressMigration')).toBe(2);
  });

  it('family/f4 沿用主点，已迁出的 investing/i4 不获得新课程已读', () => {
    const tables = emptyTables();
    tables.settings.push(
      { key: 'readNodes:family/f4', value: ['f4-n5', 'f4-n6'] },
      { key: 'readNodes:investing/i4', value: ['i4-n2', 'i4-n3'] },
    );
    const result = migrateProgress(tables);
    expect(result.changed).toBe(true);
    expectIds(settingValue(result.tables, 'readNodes:business/b1'), ['b1-n1']);
    expectIds(settingValue(result.tables, 'readNodes:business/b2'), ['b2-n5']);
    expect(settingValue(result.tables, 'readNodes:investing/i4')).toBeUndefined();
  });

  it('拆分并入同名已有键时保留旧已读，不追加已迁出的量化节点', () => {
    const tables = emptyTables();
    tables.settings.push(
      { key: 'readNodes:investing/i1', value: ['i1-n1'] },
      { key: 'readNodes:investing/i4', value: ['i4-n1', 'i4-n4'] },
      { key: 'readNodes:family/f3', value: ['f3-n1'] },
      { key: 'readNodes:communication/c5', value: ['c5-n5', 'c5-n6'] },
      { key: 'readNodes:family/f2', value: ['f2-n2', 'f2-n4'] },
    );
    const result = migrateProgress(tables);
    expectIds(settingValue(result.tables, 'readNodes:investing/i1'), ['i1-n1']);
    expectIds(settingValue(result.tables, 'readNodes:family/f3'), ['f3-n1', 'f3-n6']);
    expectIds(settingValue(result.tables, 'readNodes:family/f2'), ['f2-n5', 'f2-n7', 'f2-n10']);
    expect(settingValue(result.tables, 'readNodes:communication/c5')).toBeUndefined();
  });

  it('未知旧节点丢弃，迁移后幂等', () => {
    const tables = emptyTables();
    tables.settings.push({ key: 'readNodes:communication/c5', value: ['c5-n1', 'c5-n99'] });
    const first = migrateProgress(tables);
    expect(first.changed).toBe(true);
    expectIds(settingValue(first.tables, 'readNodes:family/f4'), ['f4-n3']);
    expect(settingValue(first.tables, 'readNodes:communication/c5')).toBeUndefined();
    const second = migrateProgress(first.tables);
    expect(second.changed).toBe(false);
    expect(second.tables).toBe(first.tables);
  });

  it('无旧键与旧模块记录时原样返回且不写 marker', () => {
    const tables = emptyTables();
    tables.settings.push({ key: 'path', value: 'b' });
    const result = migrateProgress(tables);
    expect(result.changed).toBe(false);
    expect(result.tables).toBe(tables);
    expect(settingValue(result.tables, 'progressMigration')).toBeUndefined();
  });

  it('旧模块学习记录归档到 legacyRecords:v1 且按 id 去重，checkins 原样', () => {
    const tables = emptyTables();
    tables.settings.push({
      key: 'legacyRecords:v1',
      value: {
        quizRecords: [
          {
            id: 'old-q',
            module: 'communication/c4',
            score: 80,
            passScore: 80,
            passed: true,
            questionIds: [],
            createdAt: '2026-12-01T00:00:00.000Z',
          },
        ],
        subjectives: [],
        tasksRecords: [],
      },
    });
    tables.quizRecords.push(
      {
        id: 'old-q',
        module: 'communication/c4',
        score: 80,
        passScore: 80,
        passed: true,
        questionIds: [],
        createdAt: '2026-12-01T00:00:00.000Z',
      },
      {
        id: 'new-q',
        module: 'communication/c5',
        score: 90,
        passScore: 80,
        passed: true,
        questionIds: [],
        createdAt: '2026-12-02T00:00:00.000Z',
      },
      {
        id: 'keep-q',
        module: 'communication/c1',
        score: 100,
        passScore: 80,
        passed: true,
        questionIds: [],
        createdAt: '2026-12-03T00:00:00.000Z',
      },
    );
    tables.subjectives.push({
      id: 'sub-1',
      module: 'leadership/l3',
      itemId: 'l3-s1',
      checkedPoints: [],
      note: '',
      score: 1,
      createdAt: '2026-12-01T00:00:00.000Z',
    });
    tables.tasksRecords.push({
      id: 'task-1',
      module: 'investing/i4',
      taskId: 'i4-t1',
      deliverables: '',
      createdAt: '2026-12-01T00:00:00.000Z',
    });
    tables.checkins.push({ date: '2026-12-15', modules: ['communication/c5'] });

    const result = migrateProgress(tables);
    expect(result.tables.quizRecords.map((item) => item.id)).toEqual(['keep-q']);
    expect(result.tables.subjectives).toEqual([]);
    expect(result.tables.tasksRecords).toEqual([]);
    const archive = settingValue(result.tables, 'legacyRecords:v1') as {
      quizRecords: Array<{ id: string }>;
      subjectives: Array<{ id: string }>;
      tasksRecords: Array<{ id: string }>;
    };
    expect(archive.quizRecords.map((item) => item.id)).toEqual(['old-q', 'new-q']);
    expect(archive.subjectives.map((item) => item.id)).toEqual(['sub-1']);
    expect(archive.tasksRecords.map((item) => item.id)).toEqual(['task-1']);
    expect(result.tables.checkins).toBe(tables.checkins);
  });
});

describe('progressMigration: storage v2 接入', () => {
  it('parseProgressExport 接受 v1 导出并迁移为 v2', () => {
    const raw = {
      schemaVersion: 1,
      exportedAt: '2026-12-10T00:00:00.000Z',
      tables: {
        settings: [
          { key: 'path', value: 'b' },
          { key: 'readNodes:communication/c5', value: ['c5-n6'] },
        ],
        quizRecords: [
          {
            id: 'legacy-q',
            module: 'communication/c5',
            score: 80,
            passScore: 80,
            passed: true,
            questionIds: ['c5-q1'],
            createdAt: '2026-12-10T00:00:00.000Z',
          },
        ],
        subjectives: [
          {
            id: 'legacy-s',
            module: 'communication/c5',
            itemId: 'c5-s1',
            checkedPoints: [],
            note: '',
            score: 1,
            createdAt: '2026-12-10T00:00:00.000Z',
          },
        ],
        tasksRecords: [
          {
            id: 'legacy-t',
            module: 'communication/c5',
            taskId: 'c5-t1',
            deliverables: '',
            createdAt: '2026-12-10T00:00:00.000Z',
          },
        ],
        checkins: [{ date: '2026-12-15', modules: ['communication/c5'] }],
      },
    };
    const parsed = parseProgressExport(raw);
    expect(parsed.schemaVersion).toBe(PROGRESS_SCHEMA_VERSION);
    expect(parsed.schemaVersion).toBe(2);
    expect(parsed.tables.quizRecords).toEqual([]);
    expect(parsed.tables.subjectives).toEqual([]);
    expect(parsed.tables.tasksRecords).toEqual([]);
    expect(parsed.tables.checkins).toEqual([{ date: '2026-12-15', modules: ['communication/c5'] }]);
    expect(settingValue(parsed.tables, 'path')).toBe('b');
    expect(settingValue(parsed.tables, 'progressMigration')).toBe(2);
    expectIds(settingValue(parsed.tables, 'readNodes:family/f2'), ['f2-n10']);
    expect(settingValue(parsed.tables, 'readNodes:communication/c5')).toBeUndefined();
    const archive = settingValue(parsed.tables, 'legacyRecords:v1') as {
      quizRecords: Array<{ id: string }>;
      subjectives: Array<{ id: string }>;
      tasksRecords: Array<{ id: string }>;
    };
    expect(archive.quizRecords.map((item) => item.id)).toEqual(['legacy-q']);
    expect(archive.subjectives.map((item) => item.id)).toEqual(['legacy-s']);
    expect(archive.tasksRecords.map((item) => item.id)).toEqual(['legacy-t']);
  });

  it('parseProgressExport 接受 v2 导出并拒绝其他版本', () => {
    const tables = emptyTables();
    const parsed = parseProgressExport({
      schemaVersion: 2,
      exportedAt: '2026-12-17T00:00:00.000Z',
      tables,
    });
    expect(parsed.schemaVersion).toBe(2);
    expect(parsed.tables).toEqual(tables);
    expect(() =>
      parseProgressExport({ schemaVersion: 3, exportedAt: '2026-12-17T00:00:00.000Z', tables }),
    ).toThrow(/schemaVersion/);
    expect(() =>
      parseProgressExport({ schemaVersion: '2', exportedAt: '2026-12-17T00:00:00.000Z', tables }),
    ).toThrow(/schemaVersion/);
  });

  it('store.migrate 在内存后端迁移旧键与旧模块记录，二次调用为 no-op', async () => {
    const store = createProgressStore();
    await store.setSetting('path', 'b');
    await store.setSetting('readNodes:communication/c5', ['c5-n6']);
    await store.addQuizRecord({
      id: 'legacy-quiz',
      module: 'communication/c5',
      score: 80,
      passScore: 80,
      passed: true,
      questionIds: ['c5-q1'],
      createdAt: '2026-12-10T00:00:00.000Z',
    });
    expect(await store.migrate()).toEqual({ migrated: true });
    expect(await store.getSetting('readNodes:communication/c5')).toBeUndefined();
    expectIds(await store.getSetting('readNodes:family/f2'), ['f2-n10']);
    expect(await store.getSetting('progressMigration')).toBe(2);
    expect(await store.listQuizRecords()).toEqual([]);
    const archive = (await store.getSetting('legacyRecords:v1')) as {
      quizRecords: Array<{ id: string }>;
    };
    expect(archive.quizRecords.map((item) => item.id)).toEqual(['legacy-quiz']);
    expect(await store.getSetting('path')).toBe('b');
    expect(await store.migrate()).toEqual({ migrated: false });
  });
});
