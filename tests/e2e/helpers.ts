import type { Page } from '@playwright/test';

// E2E 共享工具：直接写 IndexedDB 造数、本地日期与记录计数。
// 进度库结构见 src/storage.ts（DB growth-learning-path v1，5 张表）。
export interface SeedProgress {
  settings?: Array<{ key: string; value: unknown }>;
  quizRecords?: unknown[];
  subjectives?: unknown[];
  tasksRecords?: unknown[];
  checkins?: unknown[];
}

const STORES: Array<[string, string]> = [
  ['settings', 'key'],
  ['quizRecords', 'id'],
  ['subjectives', 'id'],
  ['tasksRecords', 'id'],
  ['checkins', 'date'],
];

/** 打开进度库（不存在则按应用同款结构建表），逐表 put 造数后关闭连接。 */
export async function seedProgress(page: Page, data: SeedProgress): Promise<void> {
  const tables: Record<string, unknown[]> = {
    settings: data.settings ?? [],
    quizRecords: data.quizRecords ?? [],
    subjectives: data.subjectives ?? [],
    tasksRecords: data.tasksRecords ?? [],
    checkins: data.checkins ?? [],
  };
  await page.goto('/');
  await page.evaluate(
    async ({ stores, rows }) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('growth-learning-path', 1);
        request.onupgradeneeded = () => {
          const database = request.result;
          for (const [name, keyPath] of stores) {
            if (!database.objectStoreNames.contains(name)) {
              database.createObjectStore(name, { keyPath });
            }
          }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(
          stores.map(([name]) => name),
          'readwrite',
        );
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
        for (const [name] of stores) {
          for (const record of rows[name] ?? []) {
            tx.objectStore(name).put(record);
          }
        }
      });
      db.close();
    },
    { stores: STORES, rows: tables },
  );
}

/** 本地时区的 yyyy-MM-dd（与统计页月历的日期口径一致）。 */
export function localDate(offsetDays = 0): string {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;
}

/** 读取某张进度表的记录数（用于等待异步落库完成）。 */
export function countRecords(page: Page, store: 'quizRecords' | 'subjectives' | 'tasksRecords' | 'checkins'): Promise<number> {
  return page.evaluate(async (storeName) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('growth-learning-path', 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const count = await new Promise<number>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const request = tx.objectStore(storeName).count();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return count;
  }, store);
}
