import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { seedProgress } from './helpers';

test('替换课程不继承旧节点已读，旧记录不挤占新课计数', async ({ page }) => {
  await seedProgress(page, {
    settings: [
      { key: 'progressMigration', value: 2 },
      { key: 'readNodes:business/b1', value: ['b1-n1', 'b1-n2', 'b1-n3', 'b1-n4', 'b1-n5', 'b1-n6'] },
    ],
    quizRecords: [], subjectives: [], tasksRecords: [], checkins: [],
  });
  await page.goto('/#/subject/business/module/b1/learn');
  await expect(page.getByTestId('node-toc')).toContainText('节点 4/6');
  await expect(page.getByTestId('node-article').locator('h2')).toHaveText(/^3\./);
  await expect(page.getByTestId('all-read-banner')).toHaveCount(0);
});

// 进度 v1→v2 自动迁移：页面加载时旧模块已读/记录/checkins 按设计迁移，导出即为 v2。
test('progress-migration: v1 数据在加载时迁移为 v2', async ({ page }, testInfo) => {
  await seedProgress(page, {
    settings: [
      { key: 'path', value: 'b' },
      { key: 'readNodes:communication/c5', value: ['c5-n6'] },
      { key: 'readNodes:investing/i4', value: ['i4-n2', 'i4-n4'] },
    ],
    quizRecords: [
      {
        id: 'legacy-quiz',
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
        id: 'legacy-sub',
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
        id: 'legacy-task',
        module: 'communication/c5',
        taskId: 'c5-t1',
        deliverables: '',
        createdAt: '2026-12-10T00:00:00.000Z',
      },
    ],
    checkins: [{ date: '2026-12-15', modules: ['communication/c5'] }],
  });

  // seedProgress 已在首页建过连接：必须 reload 让应用在造数后首次 getBackend 时执行自动迁移
  await page.reload();
  await page.goto('/#/settings');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('settings-export').click(),
  ]);
  const exportPath = testInfo.outputPath('growth-progress-v2.json');
  await download.saveAs(exportPath);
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
  expect(exported.tables.quizRecords).toEqual([]);
  expect(exported.tables.subjectives).toEqual([]);
  expect(exported.tables.tasksRecords).toEqual([]);
  expect(exported.tables.checkins).toEqual([{ date: '2026-12-15', modules: ['communication/c5'] }]);
  expect(exported.tables.settings).toContainEqual({ key: 'path', value: 'b' });
  expect(exported.tables.settings).toContainEqual({ key: 'progressMigration', value: 2 });
  expect(
    exported.tables.settings.find((item) => item.key === 'readNodes:communication/c5'),
  ).toBeUndefined();
  expect(
    exported.tables.settings.find((item) => item.key === 'readNodes:investing/i4'),
  ).toBeUndefined();
  expect(exported.tables.settings).toContainEqual({ key: 'readNodes:family/f2', value: ['f2-n10'] });
  expect(exported.tables.settings.find((item) => item.key === 'readNodes:business/b1')).toBeUndefined();
  expect(exported.tables.settings).toContainEqual({ key: 'readNodes:investing/i1', value: [] });
  const archive = exported.tables.settings.find((item) => item.key === 'legacyRecords:v1')?.value as {
    quizRecords: Array<{ id: string }>;
    subjectives: Array<{ id: string }>;
    tasksRecords: Array<{ id: string }>;
  };
  expect(archive.quizRecords.map((item) => item.id)).toEqual(['legacy-quiz']);
  expect(archive.subjectives.map((item) => item.id)).toEqual(['legacy-sub']);
  expect(archive.tasksRecords.map((item) => item.id)).toEqual(['legacy-task']);
});
