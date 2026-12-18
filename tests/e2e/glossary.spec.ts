import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// M-7：术语页聚合全部模块 glossary.json，按 en+cn 去重、按课题分组，支持检索。
// 期望值直接从构建产物计算，避免内容更新后写死数字失真。
interface CurriculumModule {
  id: string;
  seq: number;
}
interface CurriculumSubject {
  id: string;
  modules: CurriculumModule[];
}
interface GlossaryEntry {
  en: string;
  cn: string;
  meaning: string;
}

const CONTENT_ROOT = new URL('../../public/content/growth/', import.meta.url);
const curriculum = JSON.parse(
  readFileSync(fileURLToPath(new URL('curriculum.json', CONTENT_ROOT)), 'utf8'),
) as { subjects: CurriculumSubject[] };

function loadEntries(): GlossaryEntry[] {
  const seen = new Set<string>();
  const entries: GlossaryEntry[] = [];
  for (const subject of curriculum.subjects) {
    const modules = [...subject.modules].sort((a, b) => a.seq - b.seq);
    for (const mod of modules) {
      const raw = JSON.parse(
        readFileSync(
          fileURLToPath(new URL(`${subject.id}/${mod.id}/glossary.json`, CONTENT_ROOT)),
          'utf8',
        ),
      ) as unknown;
      if (!Array.isArray(raw)) continue;
      for (const entry of raw) {
        if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) continue;
        const { en, cn, meaning } = entry as Record<string, unknown>;
        if (typeof en !== 'string' || en.trim().length === 0) continue;
        if (typeof cn !== 'string' || cn.trim().length === 0) continue;
        if (typeof meaning !== 'string' || meaning.trim().length < 4) continue;
        const dedupeKey = `${en.trim().toLowerCase()}|${cn.trim().toLowerCase()}`;
        if (seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);
        entries.push({ en, cn, meaning });
      }
    }
  }
  return entries;
}

const ENTRIES = loadEntries();

test('glossary: 聚合去重、关键词检索与空结果', async ({ page }) => {
  await page.goto('/#/glossary');
  await expect(page.getByTestId('glossary-page')).toBeVisible();
  await expect(page.getByTestId('glossary-count')).toContainText(`共 ${ENTRIES.length} 条术语`);
  await expect(page.getByTestId('glossary-item')).toHaveCount(ENTRIES.length);
  await expect(page.getByTestId('glossary-empty')).toHaveCount(0);

  // 取首条术语英文作为关键词：期望命中数按 en/cn/meaning 包含匹配计算
  const keyword = ENTRIES[0].en.trim();
  const needle = keyword.toLowerCase();
  const matched = ENTRIES.filter(
    (entry) =>
      entry.en.toLowerCase().includes(needle) ||
      entry.cn.toLowerCase().includes(needle) ||
      entry.meaning.toLowerCase().includes(needle),
  ).length;
  await page.getByTestId('glossary-search').fill(keyword);
  await expect(page.getByTestId('glossary-count')).toContainText(`筛选出 ${matched} 条`);
  await expect(page.getByTestId('glossary-item')).toHaveCount(matched);

  // 无匹配关键词 → 空结果提示
  await page.getByTestId('glossary-search').fill('zzz-不存在的术语-zzz');
  await expect(page.getByTestId('glossary-count')).toContainText('筛选出 0 条');
  await expect(page.getByTestId('glossary-empty')).toContainText('未找到匹配的术语');

  // 清空检索词恢复全量
  await page.getByTestId('glossary-search').fill('');
  await expect(page.getByTestId('glossary-item')).toHaveCount(ENTRIES.length);
});
