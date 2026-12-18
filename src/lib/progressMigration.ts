import type { ProgressTables, QuizRecord, SubjectiveRecord, TaskRecord } from '../storage';

export const PROGRESS_MIGRATION_KEY = 'progressMigration';
export const PROGRESS_MIGRATION_VERSION = 2;
export const LEGACY_RECORDS_KEY = 'legacyRecords:v1';
export const READ_NODES_PREFIX = 'readNodes:';

export const LEGACY_MODULE_KEYS = [
  'communication/c4',
  'communication/c5',
  'leadership/l3',
  'family/f2',
  'family/f4',
  'investing/i4',
] as const;

export type LegacyModuleKey = (typeof LEGACY_MODULE_KEYS)[number];

export const READ_NODE_MIGRATION_MAP: Record<LegacyModuleKey, Record<string, string>> = {
  'leadership/l3': {
    'l3-n1': 'l3-n1',
    'l3-n2': 'l3-n2',
    'l3-n3': 'l3-n3',
    'l3-n4': 'l3-n7',
    'l3-n5': 'l3-n8',
    'l3-n6': 'l3-n9',
  },
  'communication/c4': {
    'c4-n1': 'l3-n3',
    'c4-n2': 'l3-n3',
    'c4-n3': 'l3-n4',
    'c4-n4': 'l3-n5',
    'c4-n5': 'l3-n6',
    'c4-n6': 'l3-n10',
  },
  'communication/c5': {
    'c5-n1': 'f4-n3',
    'c5-n2': 'f4-n2',
    'c5-n3': 'f4-n4',
    'c5-n4': 'f4-n5',
    'c5-n5': 'f3-n6',
    'c5-n6': 'f2-n10',
  },
  'family/f2': {
    'f2-n1': 'f4-n6',
    'f2-n2': 'f2-n5',
    'f2-n3': 'f2-n6',
    'f2-n4': 'f2-n7',
    'f2-n5': 'f2-n8',
    'f2-n6': 'f2-n9',
  },
  'family/f4': {
    'f4-n1': 'b2-n1',
    'f4-n2': 'b2-n2',
    'f4-n3': 'b2-n3',
    'f4-n4': 'b2-n4',
    'f4-n5': 'b1-n1',
    'f4-n6': 'b2-n5',
  },
  // 量化投研已独立成课，原始记录归档但不映射到其他成长课程。
  'investing/i4': {},
};

export interface LegacyRecordsArchive {
  quizRecords: QuizRecord[];
  subjectives: SubjectiveRecord[];
  tasksRecords: TaskRecord[];
  readNodes?: Record<string, string[]>;
}

export interface ProgressMigrationResult {
  tables: ProgressTables;
  changed: boolean;
}

const NODE_MODULE: Record<string, string> = {
  l3: 'leadership/l3',
  f2: 'family/f2',
  f3: 'family/f3',
  f4: 'family/f4',
  i1: 'investing/i1',
  b1: 'business/b1',
  b2: 'business/b2',
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const ids: string[] = [];
  for (const item of value) {
    if (typeof item === 'string' && item.length > 0 && !ids.includes(item)) ids.push(item);
  }
  return ids;
}

function readRecordList<T extends { id: string }>(value: unknown): T[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is T => isRecord(item) && typeof item.id === 'string');
}

function mergeById<T extends { id: string }>(previous: T[], incoming: T[]): T[] {
  const merged = new Map<string, T>();
  for (const item of previous) merged.set(item.id, item);
  for (const item of incoming) merged.set(item.id, item);
  return [...merged.values()];
}

function mergeLegacyArchive(previous: unknown, incoming: LegacyRecordsArchive): LegacyRecordsArchive {
  const base = isRecord(previous) ? previous : {};
  const oldRead = isRecord(base.readNodes) ? base.readNodes : {};
  const readNodes: Record<string, string[]> = {};
  for (const key of new Set([...Object.keys(oldRead), ...Object.keys(incoming.readNodes ?? {})])) {
    readNodes[key] = [...new Set([...readIds(oldRead[key]), ...readIds(incoming.readNodes?.[key])])];
  }
  return {
    quizRecords: mergeById(readRecordList<QuizRecord>(base.quizRecords), incoming.quizRecords),
    subjectives: mergeById(readRecordList<SubjectiveRecord>(base.subjectives), incoming.subjectives),
    tasksRecords: mergeById(readRecordList<TaskRecord>(base.tasksRecords), incoming.tasksRecords),
    readNodes,
  };
}

export function migrateProgress(tables: ProgressTables): ProgressMigrationResult {
  if (
    tables.settings.some(
      (item) => item.key === PROGRESS_MIGRATION_KEY && item.value === PROGRESS_MIGRATION_VERSION,
    )
  ) {
    return { tables, changed: false };
  }

  const legacyReadNodes = new Map<LegacyModuleKey, string[]>();
  for (const key of LEGACY_MODULE_KEYS) {
    const found = tables.settings.find((item) => item.key === `${READ_NODES_PREFIX}${key}`);
    if (found) legacyReadNodes.set(key, readIds(found.value));
  }

  const legacyKeys = new Set<string>(LEGACY_MODULE_KEYS);
  const legacyQuiz = tables.quizRecords.filter((record) => legacyKeys.has(record.module));
  const legacySubjectives = tables.subjectives.filter((record) => legacyKeys.has(record.module));
  const legacyTasks = tables.tasksRecords.filter((record) => legacyKeys.has(record.module));

  const hasLegacy =
    legacyReadNodes.size > 0 ||
    legacyQuiz.length > 0 ||
    legacySubjectives.length > 0 ||
    legacyTasks.length > 0;
  if (!hasLegacy) return { tables, changed: false };

  const pending = new Map<string, string[]>();
  for (const key of LEGACY_MODULE_KEYS) {
    const ids = legacyReadNodes.get(key);
    if (!ids) continue;
    const mapping = READ_NODE_MIGRATION_MAP[key];
    for (const oldId of ids) {
      const newId = mapping[oldId];
      if (!newId) continue;
      const moduleKey = NODE_MODULE[newId.replace(/-n\d+$/, '')];
      if (!moduleKey) continue;
      const bucket = pending.get(moduleKey) ?? [];
      if (!bucket.includes(newId)) bucket.push(newId);
      pending.set(moduleKey, bucket);
    }
  }

  const settings: ProgressTables['settings'] = [];
  for (const item of tables.settings) {
    if (item.key === LEGACY_RECORDS_KEY || item.key === PROGRESS_MIGRATION_KEY) continue;
    if (item.key.startsWith(READ_NODES_PREFIX)) {
      const moduleKey = item.key.slice(READ_NODES_PREFIX.length);
      if (legacyKeys.has(moduleKey)) continue;
      const extra = pending.get(moduleKey);
      if (extra) {
        pending.delete(moduleKey);
        const merged = readIds(item.value);
        for (const id of extra) if (!merged.includes(id)) merged.push(id);
        settings.push({ key: item.key, value: merged });
        continue;
      }
    }
    settings.push(item);
  }
  for (const [moduleKey, ids] of pending) {
    if (ids.length > 0) settings.push({ key: `${READ_NODES_PREFIX}${moduleKey}`, value: ids });
  }

  const previousArchive = tables.settings.find((item) => item.key === LEGACY_RECORDS_KEY)?.value;
  settings.push({
    key: LEGACY_RECORDS_KEY,
    value: mergeLegacyArchive(previousArchive, {
      quizRecords: legacyQuiz,
      subjectives: legacySubjectives,
      tasksRecords: legacyTasks,
      readNodes: Object.fromEntries(legacyReadNodes),
    }),
  });
  settings.push({ key: PROGRESS_MIGRATION_KEY, value: PROGRESS_MIGRATION_VERSION });

  return {
    tables: {
      settings,
      quizRecords: tables.quizRecords.filter((record) => !legacyKeys.has(record.module)),
      subjectives: tables.subjectives.filter((record) => !legacyKeys.has(record.module)),
      tasksRecords: tables.tasksRecords.filter((record) => !legacyKeys.has(record.module)),
      checkins: tables.checkins,
    },
    changed: true,
  };
}
