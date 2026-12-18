import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { AITier, CurriculumIndex } from './types';
import { migrateProgress } from './lib/progressMigration';

// 本地存储层（契约 3.3）：IndexedDB 为主，不可用（隐私模式/被禁用/Node 测试）时整体降级为内存实现。
export const DB_NAME = 'growth-learning-path';
export const DB_VERSION = 1;

// 降级标志（模块级）：IndexedDB 不存在时模块加载即置位，openDB 打开失败时置位。
// Layout 挂载后探测一次存储并读取该标志，降级时在页面顶部渲染告警条（契约 3.3）。
let storageDegraded = typeof indexedDB === 'undefined';

/** 同步查询本地存储是否已降级为内存实现。 */
export function isStorageDegraded(): boolean {
  return storageDegraded;
}

// ---------------------------------------------------------------------------
// 内容数据（构建期静态 JSON）：路径拼接与容错加载
// ---------------------------------------------------------------------------
export const CONTENT_ROOT = 'content/growth';

export type ModuleJsonName = 'meta' | 'nodes' | 'questions' | 'subjectives' | 'tasks' | 'glossary';

/** 模块 JSON 路径（相对站点 base；base './' + HashRouter 下由 document.baseURI 解析） */
export function contentPath(sid: string, mid: string, name: ModuleJsonName): string {
  return `${CONTENT_ROOT}/${sid}/${mid}/${name}.json`;
}

/**
 * 模块级内存缓存（契约 F-002）：同一路径重复进入命中缓存，整页刷新后自然重新拉取。
 * 缓存的是 Promise 而非结果，并发进入同一页面时也只发一次请求。
 * 请求失败时移除缓存项，避免把一次性网络错误永久缓存。
 */
const jsonCache = new Map<string, Promise<unknown>>();

/** 清空内容 JSON 内存缓存（测试或内容重建后使用；页面运行期无需调用）。 */
export function clearJsonCache(): void {
  jsonCache.clear();
}

/** fetch 相对路径 JSON；失败时抛出包含请求 URL/HTTP 状态的错误，由页面渲染降级页。 */
export function fetchJson<T>(path: string): Promise<T> {
  const url = new URL(path, document.baseURI).toString();
  const cached = jsonCache.get(url);
  if (cached) return cached as Promise<T>;
  const request = (async (): Promise<T> => {
    let response: Response;
    try {
      response = await fetch(url);
    } catch (err) {
      throw new Error(`请求失败 ${url}: ${err instanceof Error ? err.message : String(err)}`);
    }
    if (!response.ok) {
      throw new Error(`请求失败 ${url}: HTTP ${response.status}`);
    }
    try {
      return (await response.json()) as T;
    } catch (err) {
      throw new Error(`响应解析失败 ${url}: ${err instanceof Error ? err.message : String(err)}`);
    }
  })();
  jsonCache.set(url, request);
  request.catch(() => {
    if (jsonCache.get(url) === request) jsonCache.delete(url);
  });
  return request;
}

/** 课题/模块索引（Home、Subject 的唯一数据源） */
export function loadCurriculum(): Promise<CurriculumIndex> {
  return fetchJson<CurriculumIndex>(`${CONTENT_ROOT}/curriculum.json`);
}

/** 模块记录归属键：subject/module（quiz/subjective/task/checkin 共用） */
export function recordKey(sid: string, mid: string): string {
  return `${sid}/${mid}`;
}

/** 节点已读集合存于 settings：键 `readNodes:<subject/module>`，值为已读节点 id 数组 */
export const READ_NODES_PREFIX = 'readNodes:';

export function readNodesSettingKey(module: string): string {
  return `${READ_NODES_PREFIX}${module}`;
}

/** 五环节导航（学习→测验→主观→任务→里程碑） */
export const STAGES = [
  { key: 'learn', label: '学习' },
  { key: 'quiz', label: '测验' },
  { key: 'subjective', label: '主观' },
  { key: 'task', label: '任务' },
  { key: 'milestone', label: '里程碑' },
] as const;

export type StageKey = (typeof STAGES)[number]['key'];

export const TIER_ORDER: Record<AITier, number> = { human: 0, collaborate: 1, delegate: 2 };
export const TIER_LABEL: Record<AITier, string> = {
  delegate: 'AI 代劳',
  collaborate: '人机协作',
  human: '人独立完成',
};

/**
 * 节点 AI 档位修正：节点 aiTier 不得比模块更代劳（契约 2.2 单向性），
 * 违规时按模块档位渲染并 console.warn，避免页面静默展示错误能力边界。
 */
export function effectiveNodeTier(nodeTier: AITier | undefined, moduleTier: AITier, nodeId: string): AITier {
  if (!nodeTier) return moduleTier;
  if (TIER_ORDER[nodeTier] > TIER_ORDER[moduleTier]) {
    console.warn(
      `[content] 节点 ${nodeId} 的 aiTier=${nodeTier} 比模块 aiTier=${moduleTier} 更代劳，按模块档位渲染`,
    );
    return moduleTier;
  }
  return nodeTier;
}

// ---------------------------------------------------------------------------
// 进度记录（契约 3.3）
// ---------------------------------------------------------------------------
export interface QuizRecord {
  id: string;
  module: string;
  score: number;
  passScore: number;
  passed: boolean;
  questionIds: string[];
  createdAt: string;
}

export interface SubjectiveRecord {
  id: string;
  module: string;
  itemId: string;
  checkedPoints: string[];
  note: string;
  score: number;
  createdAt: string;
}

export interface TaskRecord {
  id: string;
  module: string;
  taskId: string;
  deliverables: string;
  createdAt: string;
}

export interface CheckinRecord {
  date: string;
  modules: string[];
}

type WithOptionalMeta<T> = Omit<T, 'id' | 'createdAt'> & { id?: string; createdAt?: string };

export type QuizRecordInput = WithOptionalMeta<QuizRecord>;
export type SubjectiveRecordInput = WithOptionalMeta<SubjectiveRecord>;
export type TaskRecordInput = WithOptionalMeta<TaskRecord>;

// ---------------------------------------------------------------------------
// 进度导出/导入/重置（契约 3.3 / F-011）
// ---------------------------------------------------------------------------
/** 进度文件结构版本：结构变更必须递增，并保留旧版本导入或明确拒绝。 */
export const PROGRESS_SCHEMA_VERSION = 2;

export interface SettingRecord {
  key: string;
  value: unknown;
}

export interface ProgressTables {
  settings: SettingRecord[];
  quizRecords: QuizRecord[];
  subjectives: SubjectiveRecord[];
  tasksRecords: TaskRecord[];
  checkins: CheckinRecord[];
}

export interface ProgressExport {
  schemaVersion: number;
  exportedAt: string;
  tables: ProgressTables;
  /** 部分表读取异常时为 true，并列出失败表名（不输出伪造的空表） */
  partial?: boolean;
  failedTables?: string[];
}

export type ImportMode = 'merge' | 'overwrite';

export interface ImportSummary {
  mode: ImportMode;
  settings: number;
  quizRecords: number;
  subjectives: number;
  tasksRecords: number;
  checkins: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function fail(message: string): never {
  throw new Error(`导入文件无效：${message}`);
}

function requireString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) fail(`${field} 必须为非空字符串`);
  return value;
}

function requireNumber(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) fail(`${field} 必须为有限数值`);
  return value;
}

function requireStringArray(value: unknown, field: string): string[] {
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    fail(`${field} 必须为字符串数组`);
  }
  return [...(value as string[])];
}

function requireArray(value: unknown, field: string): unknown[] {
  if (!Array.isArray(value)) fail(`${field} 必须为数组`);
  return value;
}

function parseSettings(value: unknown): SettingRecord[] {
  return requireArray(value, 'tables.settings').map((item, index) => {
    if (!isRecord(item)) fail(`tables.settings[${index}] 必须为对象`);
    return { key: requireString(item.key, `tables.settings[${index}].key`), value: item.value };
  });
}

function parseQuizRecords(value: unknown): QuizRecord[] {
  return requireArray(value, 'tables.quizRecords').map((item, index) => {
    if (!isRecord(item)) fail(`tables.quizRecords[${index}] 必须为对象`);
    return {
      id: requireString(item.id, `tables.quizRecords[${index}].id`),
      module: requireString(item.module, `tables.quizRecords[${index}].module`),
      score: requireNumber(item.score, `tables.quizRecords[${index}].score`),
      passScore: requireNumber(item.passScore, `tables.quizRecords[${index}].passScore`),
      passed: Boolean(item.passed),
      questionIds: requireStringArray(item.questionIds, `tables.quizRecords[${index}].questionIds`),
      createdAt: requireString(item.createdAt, `tables.quizRecords[${index}].createdAt`),
    };
  });
}

function parseSubjectives(value: unknown): SubjectiveRecord[] {
  return requireArray(value, 'tables.subjectives').map((item, index) => {
    if (!isRecord(item)) fail(`tables.subjectives[${index}] 必须为对象`);
    return {
      id: requireString(item.id, `tables.subjectives[${index}].id`),
      module: requireString(item.module, `tables.subjectives[${index}].module`),
      itemId: requireString(item.itemId, `tables.subjectives[${index}].itemId`),
      checkedPoints: requireStringArray(item.checkedPoints, `tables.subjectives[${index}].checkedPoints`),
      note: typeof item.note === 'string' ? item.note : '',
      score: requireNumber(item.score, `tables.subjectives[${index}].score`),
      createdAt: requireString(item.createdAt, `tables.subjectives[${index}].createdAt`),
    };
  });
}

function parseTasksRecords(value: unknown): TaskRecord[] {
  return requireArray(value, 'tables.tasksRecords').map((item, index) => {
    if (!isRecord(item)) fail(`tables.tasksRecords[${index}] 必须为对象`);
    return {
      id: requireString(item.id, `tables.tasksRecords[${index}].id`),
      module: requireString(item.module, `tables.tasksRecords[${index}].module`),
      taskId: requireString(item.taskId, `tables.tasksRecords[${index}].taskId`),
      deliverables: typeof item.deliverables === 'string' ? item.deliverables : '',
      createdAt: requireString(item.createdAt, `tables.tasksRecords[${index}].createdAt`),
    };
  });
}

function parseCheckins(value: unknown): CheckinRecord[] {
  return requireArray(value, 'tables.checkins').map((item, index) => {
    if (!isRecord(item)) fail(`tables.checkins[${index}] 必须为对象`);
    return {
      date: requireString(item.date, `tables.checkins[${index}].date`),
      modules: requireStringArray(item.modules, `tables.checkins[${index}].modules`),
    };
  });
}

/** settings 里的已读节点值可能缺失或被旧数据污染：宽松读取，只保留去重后的字符串 id */
function parseReadNodes(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const ids: string[] = [];
  for (const item of value) {
    if (typeof item === 'string' && item.length > 0 && !ids.includes(item)) ids.push(item);
  }
  return ids;
}

/**
 * 校验并规范化导入文件（契约 3.3）：schemaVersion 必须受支持，各表字段逐项校验。
 * 校验失败抛出带字段名的错误，调用方保持现有数据不变。
 */
export function parseProgressExport(raw: unknown): ProgressExport {
  if (!isRecord(raw)) fail('根节点必须为 JSON 对象');
  const version = raw.schemaVersion;
  if (version !== 1 && version !== PROGRESS_SCHEMA_VERSION) {
    fail(`不支持的 schemaVersion：${String(version)}（当前支持 1、${PROGRESS_SCHEMA_VERSION}）`);
  }
  if (!isRecord(raw.tables)) fail('缺少 tables 对象');
  const tables: ProgressTables = {
    settings: parseSettings(raw.tables.settings),
    quizRecords: parseQuizRecords(raw.tables.quizRecords),
    subjectives: parseSubjectives(raw.tables.subjectives),
    tasksRecords: parseTasksRecords(raw.tables.tasksRecords),
    checkins: parseCheckins(raw.tables.checkins),
  };
  const migrated = migrateProgress(tables);
  const result: ProgressExport = {
    schemaVersion: PROGRESS_SCHEMA_VERSION,
    exportedAt: typeof raw.exportedAt === 'string' ? raw.exportedAt : nowIso(),
    tables: migrated.tables,
  };
  if (raw.partial === true) {
    result.partial = true;
    result.failedTables = Array.isArray(raw.failedTables)
      ? raw.failedTables.filter((item): item is string => typeof item === 'string')
      : [];
  }
  return result;
}

function countTables(tables: ProgressTables): Omit<ImportSummary, 'mode'> {
  return {
    settings: tables.settings.length,
    quizRecords: tables.quizRecords.length,
    subjectives: tables.subjectives.length,
    tasksRecords: tables.tasksRecords.length,
    checkins: tables.checkins.length,
  };
}

export interface ProgressStore {
  setSetting(key: string, value: unknown): Promise<void>;
  getSetting<T = unknown>(key: string): Promise<T | undefined>;
  addQuizRecord(record: QuizRecordInput): Promise<QuizRecord>;
  listQuizRecords(module?: string): Promise<QuizRecord[]>;
  addSubjective(record: SubjectiveRecordInput): Promise<SubjectiveRecord>;
  listSubjectives(module?: string): Promise<SubjectiveRecord[]>;
  addTaskRecord(record: TaskRecordInput): Promise<TaskRecord>;
  listTasksRecords(module?: string): Promise<TaskRecord[]>;
  addCheckin(date: string, module: string): Promise<CheckinRecord>;
  listCheckins(): Promise<CheckinRecord[]>;
  /** 某模块已读节点 id 列表（按勾选顺序） */
  listReadNodes(module: string): Promise<string[]>;
  /** 标记节点已读（幂等），返回更新后的已读 id 列表 */
  markNodeRead(module: string, nodeId: string): Promise<string[]>;
  /** 取消节点已读，返回更新后的已读 id 列表 */
  unmarkNodeRead(module: string, nodeId: string): Promise<string[]>;
  /** 旧版进度迁移（v1→v2），幂等；返回是否实际发生迁移 */
  migrate(): Promise<{ migrated: boolean }>;
  /** 全量导出（含 settings）；部分表读取失败时 partial=true + failedTables */
  exportAll(): Promise<ProgressExport>;
  /** 导入进度：merge 按主键 upsert，overwrite 先清空数据表再写入 */
  importAll(data: ProgressExport, mode?: ImportMode): Promise<ImportSummary>;
  /** 清空学习数据（quiz/subjective/task/checkin 与已读节点），保留其他设置 */
  resetProgress(): Promise<void>;
}

interface ProgressDB extends DBSchema {
  settings: { key: string; value: SettingRecord };
  quizRecords: { key: string; value: QuizRecord };
  subjectives: { key: string; value: SubjectiveRecord };
  tasksRecords: { key: string; value: TaskRecord };
  checkins: { key: string; value: CheckinRecord };
}

function newRecordId(prefix: string): string {
  // 同毫秒内可能连续写入多条记录：时间戳 + 随机后缀，避免 id 冲突互相覆盖。
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

function byCreatedAt<T extends { createdAt: string }>(a: T, b: T): number {
  return a.createdAt.localeCompare(b.createdAt);
}

function fillRecord<T extends { id: string; createdAt: string }>(
  prefix: string,
  input: Omit<T, 'id' | 'createdAt'> & { id?: string; createdAt?: string },
): T {
  return {
    ...(input as Omit<T, 'id' | 'createdAt'>),
    id: input.id ?? newRecordId(prefix),
    createdAt: input.createdAt ?? nowIso(),
  } as T;
}

// ---------------------------------------------------------------------------
// 内存降级实现（IndexedDB 不可用时保持同一 API）
// ---------------------------------------------------------------------------
function createMemoryBackend(): ProgressStore {
  const settings = new Map<string, unknown>();
  const quizRecords: QuizRecord[] = [];
  const subjectives: SubjectiveRecord[] = [];
  const tasksRecords: TaskRecord[] = [];
  const checkins = new Map<string, CheckinRecord>();

  return {
    async setSetting(key, value) {
      settings.set(key, value);
    },
    async getSetting<T>(key: string) {
      return settings.get(key) as T | undefined;
    },
    async addQuizRecord(record) {
      const filled = fillRecord<QuizRecord>('quiz', record);
      quizRecords.push(filled);
      return filled;
    },
    async listQuizRecords(module) {
      return quizRecords.filter((r) => !module || r.module === module).sort(byCreatedAt);
    },
    async addSubjective(record) {
      const filled = fillRecord<SubjectiveRecord>('subjective', record);
      subjectives.push(filled);
      return filled;
    },
    async listSubjectives(module) {
      return subjectives.filter((r) => !module || r.module === module).sort(byCreatedAt);
    },
    async addTaskRecord(record) {
      const filled = fillRecord<TaskRecord>('task', record);
      tasksRecords.push(filled);
      return filled;
    },
    async listTasksRecords(module) {
      return tasksRecords.filter((r) => !module || r.module === module).sort(byCreatedAt);
    },
    async addCheckin(date, module) {
      const existing = checkins.get(date);
      const modules = existing ? [...existing.modules] : [];
      if (!modules.includes(module)) modules.push(module);
      const record: CheckinRecord = { date, modules };
      checkins.set(date, record);
      return record;
    },
    async listCheckins() {
      return [...checkins.values()].sort((a, b) => a.date.localeCompare(b.date));
    },
    async listReadNodes(module) {
      return parseReadNodes(settings.get(readNodesSettingKey(module)));
    },
    async markNodeRead(module, nodeId) {
      const key = readNodesSettingKey(module);
      const next = parseReadNodes(settings.get(key));
      if (!next.includes(nodeId)) next.push(nodeId);
      settings.set(key, next);
      return [...next];
    },
    async unmarkNodeRead(module, nodeId) {
      const key = readNodesSettingKey(module);
      const next = parseReadNodes(settings.get(key)).filter((id) => id !== nodeId);
      if (next.length > 0) settings.set(key, next);
      else settings.delete(key);
      return next;
    },
    async migrate() {
      const snapshot: ProgressTables = {
        settings: [...settings.entries()].map(([key, value]) => ({ key, value })),
        quizRecords: quizRecords.map((record) => ({ ...record, questionIds: [...record.questionIds] })),
        subjectives: subjectives.map((record) => ({ ...record, checkedPoints: [...record.checkedPoints] })),
        tasksRecords: tasksRecords.map((record) => ({ ...record })),
        checkins: [...checkins.values()].map((record) => ({
          ...record,
          modules: [...record.modules],
        })),
      };
      const result = migrateProgress(snapshot);
      if (!result.changed) return { migrated: false };
      settings.clear();
      for (const item of result.tables.settings) settings.set(item.key, item.value);
      quizRecords.length = 0;
      quizRecords.push(...result.tables.quizRecords);
      subjectives.length = 0;
      subjectives.push(...result.tables.subjectives);
      tasksRecords.length = 0;
      tasksRecords.push(...result.tables.tasksRecords);
      return { migrated: true };
    },
    async exportAll() {
      return {
        schemaVersion: PROGRESS_SCHEMA_VERSION,
        exportedAt: nowIso(),
        tables: {
          settings: [...settings.entries()].map(([key, value]) => ({ key, value })),
          quizRecords: quizRecords.map((record) => ({ ...record, questionIds: [...record.questionIds] })),
          subjectives: subjectives.map((record) => ({ ...record, checkedPoints: [...record.checkedPoints] })),
          tasksRecords: tasksRecords.map((record) => ({ ...record })),
          checkins: [...checkins.values()]
            .sort((a, b) => a.date.localeCompare(b.date))
            .map((record) => ({ ...record, modules: [...record.modules] })),
        },
      };
    },
    async importAll(data, mode = 'merge') {
      const parsed = parseProgressExport(data);
      if (mode === 'overwrite') {
        settings.clear();
        quizRecords.length = 0;
        subjectives.length = 0;
        tasksRecords.length = 0;
        checkins.clear();
      }
      for (const item of parsed.tables.settings) settings.set(item.key, item.value);
      for (const record of parsed.tables.quizRecords) {
        const index = quizRecords.findIndex((item) => item.id === record.id);
        if (index >= 0) quizRecords[index] = record;
        else quizRecords.push(record);
      }
      for (const record of parsed.tables.subjectives) {
        const index = subjectives.findIndex((item) => item.id === record.id);
        if (index >= 0) subjectives[index] = record;
        else subjectives.push(record);
      }
      for (const record of parsed.tables.tasksRecords) {
        const index = tasksRecords.findIndex((item) => item.id === record.id);
        if (index >= 0) tasksRecords[index] = record;
        else tasksRecords.push(record);
      }
      for (const record of parsed.tables.checkins) {
        const existing = checkins.get(record.date);
        const modules = existing
          ? [...new Set([...existing.modules, ...record.modules])]
          : [...record.modules];
        checkins.set(record.date, { date: record.date, modules });
      }
      return { mode, ...countTables(parsed.tables) };
    },
    async resetProgress() {
      quizRecords.length = 0;
      subjectives.length = 0;
      tasksRecords.length = 0;
      checkins.clear();
      for (const key of [...settings.keys()]) {
        if (key.startsWith(READ_NODES_PREFIX)) settings.delete(key);
      }
    },
  };
}

// ---------------------------------------------------------------------------
// IndexedDB 实现
// ---------------------------------------------------------------------------
function createIdbBackend(db: IDBPDatabase<ProgressDB>): ProgressStore {
  return {
    async setSetting(key, value) {
      await db.put('settings', { key, value });
    },
    async getSetting<T>(key: string) {
      const record = await db.get('settings', key);
      return record?.value as T | undefined;
    },
    async addQuizRecord(record) {
      const filled = fillRecord<QuizRecord>('quiz', record);
      await db.put('quizRecords', filled);
      return filled;
    },
    async listQuizRecords(module) {
      const all = await db.getAll('quizRecords');
      return all.filter((r) => !module || r.module === module).sort(byCreatedAt);
    },
    async addSubjective(record) {
      const filled = fillRecord<SubjectiveRecord>('subjective', record);
      await db.put('subjectives', filled);
      return filled;
    },
    async listSubjectives(module) {
      const all = await db.getAll('subjectives');
      return all.filter((r) => !module || r.module === module).sort(byCreatedAt);
    },
    async addTaskRecord(record) {
      const filled = fillRecord<TaskRecord>('task', record);
      await db.put('tasksRecords', filled);
      return filled;
    },
    async listTasksRecords(module) {
      const all = await db.getAll('tasksRecords');
      return all.filter((r) => !module || r.module === module).sort(byCreatedAt);
    },
    async addCheckin(date, module) {
      const existing = await db.get('checkins', date);
      const modules = existing ? [...existing.modules] : [];
      if (!modules.includes(module)) modules.push(module);
      const record: CheckinRecord = { date, modules };
      await db.put('checkins', record);
      return record;
    },
    async listCheckins() {
      const all = await db.getAll('checkins');
      return all.sort((a, b) => a.date.localeCompare(b.date));
    },
    async listReadNodes(module) {
      const record = await db.get('settings', readNodesSettingKey(module));
      return parseReadNodes(record?.value);
    },
    async markNodeRead(module, nodeId) {
      const key = readNodesSettingKey(module);
      const record = await db.get('settings', key);
      const next = parseReadNodes(record?.value);
      if (!next.includes(nodeId)) next.push(nodeId);
      await db.put('settings', { key, value: next });
      return [...next];
    },
    async unmarkNodeRead(module, nodeId) {
      const key = readNodesSettingKey(module);
      const record = await db.get('settings', key);
      const next = parseReadNodes(record?.value).filter((id) => id !== nodeId);
      if (next.length > 0) await db.put('settings', { key, value: next });
      else await db.delete('settings', key);
      return next;
    },
    async migrate() {
      let tables: ProgressTables;
      try {
        const [settingsRows, quizRows, subjectiveRows, taskRows, checkinRows] = await Promise.all([
          db.getAll('settings'),
          db.getAll('quizRecords'),
          db.getAll('subjectives'),
          db.getAll('tasksRecords'),
          db.getAll('checkins'),
        ]);
        tables = {
          settings: settingsRows,
          quizRecords: quizRows.sort(byCreatedAt),
          subjectives: subjectiveRows.sort(byCreatedAt),
          tasksRecords: taskRows.sort(byCreatedAt),
          checkins: checkinRows.sort((a, b) => a.date.localeCompare(b.date)),
        };
      } catch (err) {
        console.warn('[storage] 自动迁移读取进度失败', err);
        return { migrated: false };
      }
      const result = migrateProgress(tables);
      if (!result.changed) return { migrated: false };
      const tx = db.transaction(
        ['settings', 'quizRecords', 'subjectives', 'tasksRecords'],
        'readwrite',
      );
      await Promise.all([
        tx.objectStore('settings').clear(),
        tx.objectStore('quizRecords').clear(),
        tx.objectStore('subjectives').clear(),
        tx.objectStore('tasksRecords').clear(),
      ]);
      await Promise.all([
        ...result.tables.settings.map((item) => tx.objectStore('settings').put(item)),
        ...result.tables.quizRecords.map((record) => tx.objectStore('quizRecords').put(record)),
        ...result.tables.subjectives.map((record) => tx.objectStore('subjectives').put(record)),
        ...result.tables.tasksRecords.map((record) => tx.objectStore('tasksRecords').put(record)),
      ]);
      await tx.done;
      return { migrated: true };
    },
    async exportAll() {
      const failedTables: string[] = [];
      const read = async <T>(name: string, fn: () => Promise<T[]>): Promise<T[]> => {
        try {
          return await fn();
        } catch (err) {
          failedTables.push(name);
          console.warn(`[storage] 导出时读取 ${name} 失败`, err);
          return [];
        }
      };
      const [settingsRows, quizRows, subjectiveRows, taskRows, checkinRows] = await Promise.all([
        read('settings', () => db.getAll('settings')),
        read('quizRecords', () => db.getAll('quizRecords')),
        read('subjectives', () => db.getAll('subjectives')),
        read('tasksRecords', () => db.getAll('tasksRecords')),
        read('checkins', () => db.getAll('checkins')),
      ]);
      const result: ProgressExport = {
        schemaVersion: PROGRESS_SCHEMA_VERSION,
        exportedAt: nowIso(),
        tables: {
          settings: settingsRows,
          quizRecords: quizRows.sort(byCreatedAt),
          subjectives: subjectiveRows.sort(byCreatedAt),
          tasksRecords: taskRows.sort(byCreatedAt),
          checkins: checkinRows.sort((a, b) => a.date.localeCompare(b.date)),
        },
      };
      if (failedTables.length > 0) {
        result.partial = true;
        result.failedTables = failedTables;
      }
      return result;
    },
    async importAll(data, mode = 'merge') {
      const parsed = parseProgressExport(data);
      if (mode === 'overwrite') {
        await Promise.all([
          db.clear('settings'),
          db.clear('quizRecords'),
          db.clear('subjectives'),
          db.clear('tasksRecords'),
          db.clear('checkins'),
        ]);
      }
      for (const item of parsed.tables.settings) {
        await db.put('settings', item);
      }
      for (const record of parsed.tables.quizRecords) {
        await db.put('quizRecords', record);
      }
      for (const record of parsed.tables.subjectives) {
        await db.put('subjectives', record);
      }
      for (const record of parsed.tables.tasksRecords) {
        await db.put('tasksRecords', record);
      }
      for (const record of parsed.tables.checkins) {
        if (mode === 'merge') {
          const existing = await db.get('checkins', record.date);
          const modules = existing
            ? [...new Set([...existing.modules, ...record.modules])]
            : [...record.modules];
          await db.put('checkins', { date: record.date, modules });
        } else {
          await db.put('checkins', record);
        }
      }
      return { mode, ...countTables(parsed.tables) };
    },
    async resetProgress() {
      const settingKeys = await db.getAllKeys('settings');
      const readNodeKeys = settingKeys.filter(
        (key): key is string => typeof key === 'string' && key.startsWith(READ_NODES_PREFIX),
      );
      await Promise.all([
        db.clear('quizRecords'),
        db.clear('subjectives'),
        db.clear('tasksRecords'),
        db.clear('checkins'),
        ...readNodeKeys.map((key) => db.delete('settings', key)),
      ]);
    },
  };
}

/**
 * 创建进度仓库：同步返回，首次调用任一方法时惰性初始化。
 * `typeof indexedDB === 'undefined'` 或 openDB 抛错（隐私模式/配额）时整体降级为内存实现。
 */
/** 学习进度变更事件：模块外壳等监听后实时刷新四步状态 */
export const PROGRESS_EVENT = 'growth:progress-changed';

function withProgressNotify<T>(promise: Promise<T>): Promise<T> {
  return promise.then((result) => {
    if (typeof window !== 'undefined') window.dispatchEvent(new Event(PROGRESS_EVENT));
    return result;
  });
}

export function createProgressStore(): ProgressStore {
  let backendPromise: Promise<ProgressStore> | null = null;

  const autoMigrate = (backend: ProgressStore): Promise<ProgressStore> =>
    backend
      .migrate()
      .then(({ migrated }) => {
        if (migrated && typeof window !== 'undefined') {
          window.dispatchEvent(new Event(PROGRESS_EVENT));
        }
        return backend;
      })
      .catch((err) => {
        console.warn('[storage] 进度自动迁移失败，保持原数据', err);
        return backend;
      });

  const getBackend = (): Promise<ProgressStore> => {
    if (!backendPromise) {
      backendPromise = (async () => {
        if (typeof indexedDB === 'undefined') {
          storageDegraded = true;
          return autoMigrate(createMemoryBackend());
        }
        try {
          const db = await openDB<ProgressDB>(DB_NAME, DB_VERSION, {
            upgrade(database) {
              if (!database.objectStoreNames.contains('settings')) {
                database.createObjectStore('settings', { keyPath: 'key' });
              }
              if (!database.objectStoreNames.contains('quizRecords')) {
                database.createObjectStore('quizRecords', { keyPath: 'id' });
              }
              if (!database.objectStoreNames.contains('subjectives')) {
                database.createObjectStore('subjectives', { keyPath: 'id' });
              }
              if (!database.objectStoreNames.contains('tasksRecords')) {
                database.createObjectStore('tasksRecords', { keyPath: 'id' });
              }
              if (!database.objectStoreNames.contains('checkins')) {
                database.createObjectStore('checkins', { keyPath: 'date' });
              }
            },
          });
          return autoMigrate(createIdbBackend(db));
        } catch (err) {
          storageDegraded = true;
          console.warn('[storage] IndexedDB 不可用，降级为内存实现（刷新后进度不保留）', err);
          return autoMigrate(createMemoryBackend());
        }
      })();
    }
    return backendPromise;
  };

  return {
    setSetting: (key, value) => getBackend().then((backend) => backend.setSetting(key, value)),
    getSetting: <T>(key: string) => getBackend().then((backend) => backend.getSetting<T>(key)),
    addQuizRecord: (record) =>
      withProgressNotify(getBackend().then((backend) => backend.addQuizRecord(record))),
    listQuizRecords: (module) => getBackend().then((backend) => backend.listQuizRecords(module)),
    addSubjective: (record) =>
      withProgressNotify(getBackend().then((backend) => backend.addSubjective(record))),
    listSubjectives: (module) => getBackend().then((backend) => backend.listSubjectives(module)),
    addTaskRecord: (record) =>
      withProgressNotify(getBackend().then((backend) => backend.addTaskRecord(record))),
    listTasksRecords: (module) => getBackend().then((backend) => backend.listTasksRecords(module)),
    addCheckin: (date, module) =>
      withProgressNotify(getBackend().then((backend) => backend.addCheckin(date, module))),
    listCheckins: () => getBackend().then((backend) => backend.listCheckins()),
    listReadNodes: (module) => getBackend().then((backend) => backend.listReadNodes(module)),
    markNodeRead: (module, nodeId) =>
      withProgressNotify(getBackend().then((backend) => backend.markNodeRead(module, nodeId))),
    unmarkNodeRead: (module, nodeId) =>
      withProgressNotify(getBackend().then((backend) => backend.unmarkNodeRead(module, nodeId))),
    migrate: () => getBackend().then((backend) => backend.migrate()),
    exportAll: () => getBackend().then((backend) => backend.exportAll()),
    importAll: (data, mode) =>
      withProgressNotify(getBackend().then((backend) => backend.importAll(data, mode))),
    resetProgress: () =>
      withProgressNotify(getBackend().then((backend) => backend.resetProgress())),
  };
}

let sharedStore: ProgressStore | null = null;

/** 页面共享的进度仓库单例 */
export function getProgressStore(): ProgressStore {
  if (!sharedStore) sharedStore = createProgressStore();
  return sharedStore;
}
