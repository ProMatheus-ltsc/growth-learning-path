import { useCallback, useEffect, useMemo, useRef, useState, type SyntheticEvent } from 'react';
import { Link } from 'react-router-dom';
import type {
  AITier,
  CurriculumIndex,
  DepthTier,
  LessonNode,
  ModuleConfig,
} from '../types';
import {
  TIER_LABEL,
  contentPath,
  effectiveNodeTier,
  fetchJson,
  loadCurriculum,
} from '../storage';

type FilterKey = 'all' | AITier;

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'delegate', label: 'AI 代劳' },
  { key: 'collaborate', label: '人机协作' },
  { key: 'human', label: '人独立完成' },
];

const DEPTH_LABEL: Record<DepthTier, string> = {
  deep: '深度',
  standard: '标准',
  overview: '概览',
};

interface ModuleCard {
  sid: string;
  subjectTitle: string;
  mid: string;
  title: string;
  code: string;
  desc: string;
  depth: DepthTier;
  aiTier: AITier;
  /** meta.json 加载失败时按 curriculum 兜底并标注 */
  metaMissing: boolean;
}

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; cards: ModuleCard[] };

type NodeState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; nodes: LessonNode[] };

/** 节点级 AI 边界摘要：展开时才懒加载 nodes.json，失败显示「节点数据缺失」。 */
function NodeBoundary({ sid, mid, moduleTier }: { sid: string; mid: string; moduleTier: AITier }) {
  const [state, setState] = useState<NodeState>({ status: 'idle' });
  const startedRef = useRef(false);

  const load = useCallback(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    setState({ status: 'loading' });
    fetchJson<LessonNode[]>(contentPath(sid, mid, 'nodes'))
      .then((nodes) => setState({ status: 'ready', nodes }))
      .catch(() => setState({ status: 'error' }));
  }, [sid, mid]);

  const onToggle = (event: SyntheticEvent<HTMLDetailsElement>) => {
    if (event.currentTarget.open) load();
  };

  return (
    <details
      data-testid={`aimap-nodes-${mid}`}
      onToggle={onToggle}
      className="rounded border border-slate-100 bg-slate-50 p-2 text-sm"
    >
      <summary className="cursor-pointer text-slate-600">展开节点级 AI 边界（人必须做什么）</summary>
      {state.status === 'loading' && <p className="mt-2 text-slate-500">正在加载节点数据…</p>}
      {state.status === 'error' && <p className="mt-2 text-amber-700">节点数据缺失</p>}
      {state.status === 'ready' && (
        <ol className="mt-2 space-y-2">
          {state.nodes.map((node) => {
            const tier = effectiveNodeTier(node.aiTier, moduleTier, node.id);
            return (
              <li key={node.id} className="rounded bg-white p-2">
                <p className="font-medium text-slate-700">
                  {node.seq}. {node.title}
                  <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">
                    {TIER_LABEL[tier]}
                  </span>
                </p>
                <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs text-slate-600">
                  {node.aiRole.humanMust.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </li>
            );
          })}
        </ol>
      )}
    </details>
  );
}

export default function AIMap() {
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [reloadKey, setReloadKey] = useState(0);
  const [filter, setFilter] = useState<FilterKey>('all');

  useEffect(() => {
    let alive = true;
    setState({ status: 'loading' });
    loadCurriculum()
      .then(async (data: CurriculumIndex) => {
        const entries = data.subjects.flatMap((subject) =>
          subject.modules.map((module) => ({ sid: subject.id, subjectTitle: subject.title, module })),
        );
        // 计数以模块 meta.json 的 aiTier 为准；meta 缺失时用 curriculum 兜底并标注。
        const cards = await Promise.all(
          entries.map(async ({ sid, subjectTitle, module }): Promise<ModuleCard> => {
            const base: ModuleCard = {
              sid,
              subjectTitle,
              mid: module.id,
              title: module.title,
              code: module.code,
              desc: module.desc,
              depth: module.depth,
              aiTier: module.aiTier,
              metaMissing: false,
            };
            try {
              const meta = await fetchJson<ModuleConfig>(contentPath(sid, module.id, 'meta'));
              return {
                ...base,
                title: meta.title ?? base.title,
                desc: meta.desc ?? base.desc,
                depth: meta.depth ?? base.depth,
                aiTier: meta.aiTier ?? base.aiTier,
              };
            } catch {
              return { ...base, metaMissing: true };
            }
          }),
        );
        if (alive) setState({ status: 'ready', cards });
      })
      .catch((err: unknown) => {
        if (alive) {
          setState({ status: 'error', message: err instanceof Error ? err.message : String(err) });
        }
      });
    return () => {
      alive = false;
    };
  }, [reloadKey]);

  const cards = state.status === 'ready' ? state.cards : [];

  const counts = useMemo(() => {
    const base: Record<FilterKey, number> = { all: cards.length, delegate: 0, collaborate: 0, human: 0 };
    for (const card of cards) base[card.aiTier] += 1;
    return base;
  }, [cards]);

  const visible = filter === 'all' ? cards : cards.filter((card) => card.aiTier === filter);
  const activeLabel = FILTERS.find((item) => item.key === filter)?.label ?? '全部';

  return (
    <section data-testid="aimap-page" className="mx-auto max-w-4xl space-y-4 px-4 py-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold">AI 能力地图</h1>
        <p className="text-sm text-slate-500">
          按模块 AI 档位筛选：计数来自每个模块的 meta.json，与 content-pack.json 的 aiTier 统计一致。
        </p>
      </header>

      {state.status === 'loading' && <p className="text-sm text-slate-500">正在加载模块档位…</p>}

      {state.status === 'error' && (
        <div
          role="alert"
          data-testid="aimap-error"
          className="flex flex-wrap items-center gap-3 rounded border border-red-300 bg-red-50 p-4 text-sm text-red-700"
        >
          <span>AI 地图数据加载失败：{state.message}</span>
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
          <div data-testid="aimap-filter" className="flex flex-wrap gap-2" role="group" aria-label="AI 档位筛选">
            {FILTERS.map((item) => {
              const active = filter === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  data-testid={`aimap-filter-${item.key}`}
                  aria-pressed={active}
                  onClick={() => setFilter(item.key)}
                  className={`flex items-center gap-2 rounded border px-3 py-1.5 text-sm ${
                    active
                      ? 'border-blue-500 bg-blue-50 text-blue-700'
                      : 'border-slate-300 bg-white text-slate-600 hover:border-blue-300'
                  }`}
                >
                  <span>{item.label}</span>
                  <span
                    data-testid={`aimap-count-${item.key}`}
                    className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600"
                  >
                    {counts[item.key]}
                  </span>
                </button>
              );
            })}
          </div>

          <p data-testid="aimap-result-count" className="text-sm text-slate-500">
            当前筛选「{activeLabel}」：{visible.length} 个模块
          </p>

          {visible.length === 0 ? (
            <div
              data-testid="aimap-empty"
              className="space-y-2 rounded border border-amber-300 bg-amber-50 p-4 text-sm text-amber-800"
            >
              <p>没有匹配的模块：当前筛选下没有任何模块。</p>
              <button
                type="button"
                data-testid="aimap-clear"
                onClick={() => setFilter('all')}
                className="rounded border border-amber-400 px-3 py-1 hover:bg-amber-100"
              >
                清除筛选
              </button>
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {visible.map((card) => (
                <article
                  key={`${card.sid}/${card.mid}`}
                  data-testid="aimap-module-card"
                  data-tier={card.aiTier}
                  className="space-y-2 rounded border border-slate-200 bg-white p-4"
                >
                  <Link
                    data-testid={`aimap-module-link-${card.mid}`}
                    to={`/subject/${card.sid}/module/${card.mid}/learn`}
                    className="block space-y-1 hover:text-blue-700"
                  >
                    <span className="flex flex-wrap items-baseline gap-2">
                      <span className="font-mono text-xs text-slate-400">{card.code}</span>
                      <span className="font-semibold">{card.title}</span>
                    </span>
                    <span className="block text-xs text-slate-500">
                      {card.subjectTitle} · {DEPTH_LABEL[card.depth]} · {TIER_LABEL[card.aiTier]}
                    </span>
                    <span className="block text-sm text-slate-600">{card.desc}</span>
                  </Link>
                  {card.metaMissing && <p className="text-xs text-amber-700">meta.json 缺失，按 curriculum 兜底</p>}
                  <NodeBoundary sid={card.sid} mid={card.mid} moduleTier={card.aiTier} />
                </article>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
