import { useEffect, useMemo, useState } from 'react';
import { LoadingSpinner } from '@shared/core/components/LoadingSpinner';
import { EmptyState } from '@shared/core/components/EmptyState';
import type { CurriculumIndex, GlossaryItem } from '../types';
import { contentPath, fetchJson, loadCurriculum } from '../storage';

interface AggregateItem extends GlossaryItem {
  sid: string;
  moduleCode: string;
  moduleTitle: string;
}

interface GlossaryGroup {
  sid: string;
  title: string;
  items: AggregateItem[];
}

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | {
      status: 'ready';
      groups: GlossaryGroup[];
      total: number;
      skipped: number;
      failed: string[];
    };

function glossaryEntryIssue(value: unknown): string | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return '条目不是对象';
  const record = value as Record<string, unknown>;
  if (typeof record.en !== 'string' || record.en.trim().length === 0) return 'en 为空';
  if (typeof record.cn !== 'string' || record.cn.trim().length === 0) return 'cn 为空';
  if (typeof record.meaning !== 'string' || record.meaning.trim().length < 4) {
    return 'meaning 少于 4 字符';
  }
  return null;
}

/**
 * 术语页（契约 3.1）：聚合 curriculum 内各模块 glossary.json，
 * 按 en+cn 去重、按课题分组展示，支持关键词检索；非法条目跳过并 console.warn。
 */
export default function Glossary() {
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [reloadKey, setReloadKey] = useState(0);
  const [query, setQuery] = useState('');

  useEffect(() => {
    let alive = true;
    setState({ status: 'loading' });
    (async () => {
      try {
        const curriculum: CurriculumIndex = await loadCurriculum();
        if (!alive) return;
        const seen = new Set<string>();
        const failed: string[] = [];
        let skipped = 0;
        const groups: GlossaryGroup[] = [];
        for (const subject of curriculum.subjects) {
          const group: GlossaryGroup = { sid: subject.id, title: subject.title, items: [] };
          const modules = [...subject.modules].sort((a, b) => a.seq - b.seq);
          for (const mod of modules) {
            const key = `${subject.id}/${mod.id}`;
            let entries: unknown;
            try {
              entries = await fetchJson<unknown>(contentPath(subject.id, mod.id, 'glossary'));
            } catch (err) {
              failed.push(key);
              console.warn(`[glossary] 模块 ${key} 术语加载失败`, err);
              continue;
            }
            if (!Array.isArray(entries)) {
              failed.push(key);
              console.warn(`[glossary] 模块 ${key} glossary.json 不是数组，已跳过`);
              continue;
            }
            entries.forEach((entry, index) => {
              const issue = glossaryEntryIssue(entry);
              if (issue !== null) {
                skipped += 1;
                console.warn(`[glossary] 跳过无效术语 ${key}#${index}：${issue}`);
                return;
              }
              const item = entry as GlossaryItem;
              const dedupeKey = `${item.en.trim().toLowerCase()}|${item.cn.trim().toLowerCase()}`;
              if (seen.has(dedupeKey)) return;
              seen.add(dedupeKey);
              group.items.push({
                ...item,
                sid: subject.id,
                moduleCode: mod.code,
                moduleTitle: mod.title,
              });
            });
          }
          if (group.items.length > 0) groups.push(group);
        }
        if (!alive) return;
        setState({ status: 'ready', groups, total: seen.size, skipped, failed });
      } catch (err: unknown) {
        if (alive) {
          setState({ status: 'error', message: err instanceof Error ? err.message : String(err) });
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [reloadKey]);

  const filteredGroups = useMemo(() => {
    if (state.status !== 'ready') return [];
    const keyword = query.trim().toLowerCase();
    if (!keyword) return state.groups;
    return state.groups
      .map((group) => ({
        ...group,
        items: group.items.filter(
          (item) =>
            item.en.toLowerCase().includes(keyword) ||
            item.cn.toLowerCase().includes(keyword) ||
            item.meaning.toLowerCase().includes(keyword),
        ),
      }))
      .filter((group) => group.items.length > 0);
  }, [state, query]);

  const filteredCount = filteredGroups.reduce((sum, group) => sum + group.items.length, 0);

  return (
    <section data-testid="glossary-page" className="mx-auto max-w-4xl space-y-4 px-4 py-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold">术语库</h1>
        <p className="text-sm text-slate-500">
          聚合全部模块的中英术语；相同术语（英文+中文一致）跨模块只展示一次。
        </p>
      </header>

      {state.status === 'loading' && <LoadingSpinner message="正在加载术语数据…" />}

      {state.status === 'error' && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 rounded border border-red-300 bg-red-50 p-4 text-sm text-red-700"
        >
          <span>术语数据加载失败：{state.message}</span>
          <button
            type="button"
            onClick={() => setReloadKey((key) => key + 1)}
            className="rounded border border-red-400 px-3 py-1 hover:bg-red-100"
          >
            重试
          </button>
        </div>
      )}

      {state.status === 'ready' && (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="search"
              data-testid="glossary-search"
              aria-label="搜索术语"
              placeholder="搜索英文、中文或释义…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="w-full max-w-md rounded border border-slate-300 p-2 text-sm md:w-80"
            />
            <p data-testid="glossary-count" className="text-sm text-slate-500">
              共 {state.total} 条术语
              {query.trim() ? `，筛选出 ${filteredCount} 条` : ''}
            </p>
          </div>

          {state.failed.length > 0 && (
            <p
              data-testid="glossary-load-note"
              className="rounded border border-amber-300 bg-amber-50 p-3 text-xs text-amber-800"
            >
              部分模块术语加载失败（{state.failed.join('、')}），已展示其余模块的术语。
            </p>
          )}

          {state.skipped > 0 && (
            <p
              data-testid="glossary-skipped-note"
              className="rounded border border-amber-300 bg-amber-50 p-3 text-xs text-amber-800"
            >
              已跳过 {state.skipped} 条缺字段或格式非法的术语条目。
            </p>
          )}

          {filteredGroups.length === 0 ? (
            <div data-testid="glossary-empty" className="rounded border border-slate-200 bg-white p-4">
              <EmptyState
                title={state.total === 0 ? '暂无术语数据' : '未找到匹配的术语，换个关键词试试。'}
                description={
                  state.total === 0 ? '请先运行 npm run content:build 生成术语内容。' : undefined
                }
              />
            </div>
          ) : (
            filteredGroups.map((group) => (
              <section key={group.sid} className="space-y-2">
                <h2 className="text-lg font-semibold text-slate-700">{group.title}</h2>
                <ul className="grid gap-2 md:grid-cols-2">
                  {group.items.map((item) => (
                    <li
                      key={`${item.sid}/${item.moduleCode}/${item.en}/${item.cn}`}
                      data-testid="glossary-item"
                      className="rounded border border-slate-200 bg-white p-3 text-sm"
                    >
                      <p className="font-medium text-slate-800">
                        {item.en} <span className="text-slate-500">/ {item.cn}</span>
                      </p>
                      <p className="text-slate-600">{item.meaning}</p>
                      <p className="mt-1 text-xs text-slate-400">
                        来源：{item.moduleCode} · {item.moduleTitle}
                      </p>
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
        </>
      )}
    </section>
  );
}
