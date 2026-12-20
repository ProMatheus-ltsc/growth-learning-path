import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import {
  Brain,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  ClipboardCheck,
  Clock,
  UserCheck,
} from 'lucide-react';
import { useToast } from '@shared/core/hooks/useToast';
import { LoadingSpinner } from '@shared/core/components/LoadingSpinner';
import { EmptyState } from '@shared/core/components/EmptyState';
import type { AIRole, LessonNode, ModuleConfig, Question } from '../types';
import {
  TIER_LABEL,
  contentPath,
  effectiveNodeTier,
  fetchJson,
  getProgressStore,
  recordKey,
} from '../storage';
import { filterValidQuestions } from '../lib/quiz';
import { expandDenseLists } from '../lib/readable';
import { enhanceMarkdown } from '../lib/markdownEnhance';
import ModuleChrome from '../components/ModuleChrome';
import NodeQuiz from '../components/NodeQuiz';

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; meta: ModuleConfig; nodes: LessonNode[]; questions: Question[] };

const MASTERY_COLUMNS = [
  {
    key: 'human' as const,
    testId: 'mastery-human-must',
    label: '必须人掌握',
    desc: '独立写出 / 讲清取舍',
    icon: UserCheck,
    head: 'border-blue-500 bg-blue-600 text-white',
    body: 'border-blue-200 bg-blue-50/50',
    dot: 'bg-blue-500',
    headDesc: 'text-blue-100',
  },
  {
    key: 'verify' as const,
    testId: 'mastery-verify',
    label: '自检标准',
    desc: '对照检查自己做到',
    icon: ClipboardCheck,
    head: 'border-slate-300 bg-white text-slate-700',
    body: 'border-slate-200 bg-white',
    dot: 'bg-slate-400',
    headDesc: 'text-slate-400',
  },
  {
    key: 'ai' as const,
    testId: 'mastery-ai-can',
    label: '可交给 AI',
    desc: '生成后验证即可',
    icon: Brain,
    head: 'border-slate-200 bg-slate-50 text-slate-500',
    body: 'border-slate-100 bg-slate-50/60',
    dot: 'bg-slate-300',
    headDesc: 'text-slate-400',
  },
];

/** 学习页主区：拓展讲解当前节点「人必须掌握」的部分；AI 复现提示词折叠为可选参考。 */
function MasteryCard({ node }: { node: LessonNode }) {
  const role: AIRole = node.aiRole ?? { aiDoes: [], humanMust: [], verify: [], prompt: '' };
  const [copied, setCopied] = useState(false);
  // 内容源里大量列表项用「；」串联多个概念，一条可长达 400–500 字。
  // 渲染前展开成父子层级，让每个概念各占一行，眼睛有落点。
  const guide = expandDenseLists((node.humanGuide ?? '').trim());
  const prompt = (role.prompt ?? '').trim();
  const itemsByColumn: Record<(typeof MASTERY_COLUMNS)[number]['key'], string[]> = {
    human: (role.humanMust ?? []).filter((item) => item.trim().length > 0),
    verify: (role.verify ?? []).filter((item) => item.trim().length > 0),
    ai: (role.aiDoes ?? []).filter((item) => item.trim().length > 0),
  };

  const copyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section data-testid="mastery-card" className="mt-5 space-y-3">
      <div>
        <h3 className="text-base font-bold text-slate-900">本节点人必须掌握</h3>
        <p className="mt-0.5 text-xs text-slate-500">先能独立做到、说清自检标准，再谈交给 AI 提效。</p>
      </div>
      {guide.length > 0 && (
        <div
          data-testid="mastery-guide"
          className="markdown-body rounded-lg border border-blue-200 bg-blue-50/50 px-4 py-3 text-sm"
        >
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            rehypePlugins={[rehypeHighlight, enhanceMarkdown]}
          >
            {guide}
          </ReactMarkdown>
        </div>
      )}
      <div className="grid gap-2 md:grid-cols-3" aria-label="人机分工">
        {MASTERY_COLUMNS.map((col) => {
          const items = itemsByColumn[col.key];
          const Icon = col.icon;
          return (
            <div key={col.key} className={`overflow-hidden rounded-lg border ${col.body}`}>
              <div className={`flex items-center gap-1.5 border-b px-3 py-1.5 ${col.head}`}>
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="text-xs font-bold">{col.label}</span>
                <span className={`ml-auto text-[10px] ${col.headDesc}`}>{col.desc}</span>
              </div>
              {items.length > 0 ? (
                <ul data-testid={col.testId} className="space-y-1 px-3 py-2">
                  {items.map((item) => (
                    <li key={item} className="flex items-start gap-1.5 text-xs leading-5 text-slate-600">
                      <span className={`mt-2 h-1 w-1 shrink-0 rounded-full ${col.dot}`} />
                      {item}
                    </li>
                  ))}
                </ul>
              ) : (
                <p data-testid={col.testId} className="px-3 py-2 text-[11px] text-amber-600">
                  内容缺失
                </p>
              )}
            </div>
          );
        })}
      </div>
      <details
        data-testid="ai-collab-reference"
        className="rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2 text-sm"
      >
        <summary className="cursor-pointer text-xs text-slate-500">
          AI 协作参考（可选展开）：AI 能做什么 · 复现提示词
        </summary>
        <div className="mt-2 space-y-2">
          {prompt.length > 0 ? (
            <>
              <pre className="max-h-56 overflow-auto whitespace-pre-wrap rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-700">
                {prompt}
              </pre>
              <button
                type="button"
                onClick={copyPrompt}
                className="rounded-lg border border-blue-300 px-2.5 py-1 text-xs text-blue-700 hover:bg-blue-50"
              >
                {copied ? '已复制' : '复制提示词'}
              </button>
            </>
          ) : (
            <p className="text-sm text-amber-600">内容缺失</p>
          )}
        </div>
      </details>
    </section>
  );
}

export default function ModuleLearn() {
  const { sid = '', mid = '' } = useParams();
  const moduleKey = recordKey(sid, mid);
  const store = useMemo(() => getProgressStore(), []);
  const { showToast } = useToast();
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [reloadKey, setReloadKey] = useState(0);
  const [activeNodeId, setActiveNodeId] = useState<string | null>(null);
  const [readIds, setReadIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    setState({ status: 'loading' });
    Promise.all([
      fetchJson<ModuleConfig>(contentPath(sid, mid, 'meta')),
      fetchJson<LessonNode[]>(contentPath(sid, mid, 'nodes')),
      fetchJson<unknown>(contentPath(sid, mid, 'questions')).catch(() => []),
      store.listReadNodes(moduleKey).catch(() => [] as string[]),
    ])
      .then(([meta, nodes, rawQuestions, readNodes]) => {
        if (!alive) return;
        const sorted = [...nodes].sort((a, b) => a.seq - b.seq);
        const readSet = new Set(readNodes);
        const firstUnread = sorted.find((node) => !readSet.has(node.id)) ?? sorted[0];
        setState({ status: 'ready', meta, nodes, questions: filterValidQuestions(rawQuestions) });
        setReadIds(readNodes);
        setActiveNodeId(firstUnread ? firstUnread.id : null);
      })
      .catch((err: unknown) => {
        if (alive) {
          setState({ status: 'error', message: err instanceof Error ? err.message : String(err) });
        }
      });
    return () => {
      alive = false;
    };
  }, [sid, mid, reloadKey, store, moduleKey]);

  const sortedNodes = useMemo(() => {
    if (state.status !== 'ready') return [];
    return [...state.nodes].sort((a, b) => a.seq - b.seq);
  }, [state]);

  // 历史记录保留在存储中，退役节点不计入本课的已读数。
  const readSet = useMemo(() => {
    const current = new Set(sortedNodes.map((node) => node.id));
    return new Set(readIds.filter((id) => current.has(id)));
  }, [readIds, sortedNodes]);
  const allRead = sortedNodes.length > 0 && sortedNodes.every((node) => readSet.has(node.id));

  if (state.status === 'loading') {
    return (
      <ModuleChrome subjectId={sid} moduleId={mid} active="learn">
        <LoadingSpinner message="正在加载模块内容…" />
      </ModuleChrome>
    );
  }

  if (state.status === 'error') {
    return (
      <ModuleChrome subjectId={sid} moduleId={mid} active="learn">
        <section data-testid="module-load-fallback" className="space-y-3">
          <EmptyState
            title={`模块 ${sid}/${mid} 数据加载失败`}
            description={state.message}
            action={
              <div className="flex flex-wrap items-center justify-center gap-3 text-sm">
                <button
                  type="button"
                  onClick={() => setReloadKey((key) => key + 1)}
                  className="rounded border border-slate-300 px-3 py-1 hover:bg-slate-100"
                >
                  重试
                </button>
                <Link to={`/subject/${sid}`} className="text-blue-600 hover:underline">
                  返回课题页
                </Link>
                <Link to="/" className="text-blue-600 hover:underline">
                  返回首页
                </Link>
              </div>
            }
          />
        </section>
      </ModuleChrome>
    );
  }

  const { meta } = state;
  const activeIndexRaw = sortedNodes.findIndex((node) => node.id === activeNodeId);
  const activeIndex = activeIndexRaw >= 0 ? activeIndexRaw : 0;
  const activeNode = sortedNodes[activeIndex];
  const tier = activeNode
    ? effectiveNodeTier(activeNode.aiTier, meta.aiTier, activeNode.id)
    : meta.aiTier;
  const activeRead = activeNode ? readSet.has(activeNode.id) : false;
  const prevNode = activeIndex > 0 ? sortedNodes[activeIndex - 1] : null;
  const isLast = activeIndex === sortedNodes.length - 1;

  const markRead = async (nodeId: string): Promise<boolean> => {
    setSaving(true);
    try {
      const next = await store.markNodeRead(moduleKey, nodeId);
      setReadIds(next);
      return true;
    } catch (err: unknown) {
      showToast(`保存已读失败：${err instanceof Error ? err.message : String(err)}`, 'error');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const unmarkRead = async (nodeId: string) => {
    if (saving) return;
    setSaving(true);
    try {
      const next = await store.unmarkNodeRead(moduleKey, nodeId);
      setReadIds(next);
    } catch (err: unknown) {
      showToast(`取消已读失败：${err instanceof Error ? err.message : String(err)}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  const markAndContinue = async () => {
    if (!activeNode || saving) return;
    if (!activeRead) {
      const ok = await markRead(activeNode.id);
      if (!ok) return;
    }
    const next = sortedNodes[activeIndex + 1];
    if (next) setActiveNodeId(next.id);
  };

  return (
    <ModuleChrome subjectId={sid} moduleId={mid} active="learn">
      {!activeNode ? (
        <EmptyState title="暂无学习节点" description="该模块暂未提供学习内容，请稍后再来。" />
      ) : (
        <div className="md:grid md:grid-cols-[240px_minmax(0,1fr)] md:gap-5">
          <aside
            data-testid="node-toc"
            className="card mb-4 h-fit p-2 md:sticky md:top-4 md:mb-0 md:self-start"
          >
            <div className="flex items-center justify-between px-2 pb-1.5 pt-1">
              <span className="text-xs font-semibold text-slate-400">
                节点 {readSet.size}/{sortedNodes.length}
              </span>
              {allRead && (
                <span
                  data-testid="toc-all-read"
                  className="inline-flex items-center gap-0.5 text-[11px] text-emerald-600"
                >
                  <CheckCircle2 className="h-3 w-3" /> 已读完
                </span>
              )}
            </div>
            <ol className="max-h-80 space-y-0.5 overflow-y-auto md:max-h-[65vh]">
              {sortedNodes.map((node, index) => {
                const active = node.id === activeNode.id;
                const done = readSet.has(node.id);
                return (
                  <li key={node.id}>
                    <button
                      type="button"
                      data-testid={`node-toc-item-${index + 1}`}
                      onClick={() => setActiveNodeId(node.id)}
                      aria-current={active ? 'true' : undefined}
                      className={`flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left text-sm transition-colors ${
                        active ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <span
                        className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                          done
                            ? 'bg-emerald-500 text-white'
                            : active
                              ? 'bg-blue-600 text-white'
                              : 'bg-slate-200 text-slate-500'
                        }`}
                      >
                        {node.seq}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block leading-5">{node.title}</span>
                        <span className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-400">
                          <Clock className="h-2.5 w-2.5" /> {node.durationMin} 分钟
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </aside>

          <div className="min-w-0">
            <article data-testid="node-article" className="card px-6 py-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    {activeNode.seq}. {activeNode.title}
                  </h2>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" /> 预计 {activeNode.durationMin} 分钟
                    </span>
                    <span className="rounded bg-slate-50 px-1.5 py-0.5 ring-1 ring-inset ring-slate-200">
                      {TIER_LABEL[tier]}
                    </span>
                    {activeRead ? (
                      <span
                        data-testid="node-read-status"
                        className="inline-flex items-center gap-1 text-emerald-600"
                      >
                        <CheckCircle2 className="h-3 w-3" /> 已标记读完
                      </span>
                    ) : (
                      <span
                        data-testid="node-read-status"
                        className="inline-flex items-center gap-1 text-slate-400"
                      >
                        <Circle className="h-3 w-3" /> 未标记
                      </span>
                    )}
                  </div>
                </div>
                {activeRead && (
                  <button
                    type="button"
                    data-testid="node-unmark"
                    disabled={saving}
                    onClick={() => void unmarkRead(activeNode.id)}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-500 hover:border-rose-200 hover:text-rose-500 disabled:opacity-50"
                  >
                    取消已读
                  </button>
                )}
              </div>

              <div className="markdown-body">
                <ReactMarkdown
                  remarkPlugins={[remarkGfm]}
                  rehypePlugins={[rehypeHighlight, enhanceMarkdown]}
                >
                  {expandDenseLists(activeNode.content)}
                </ReactMarkdown>
              </div>

              <MasteryCard node={activeNode} />

              <NodeQuiz key={activeNode.id} nodeId={activeNode.id} questions={state.questions} />

              <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  data-testid="node-prev"
                  disabled={!prevNode}
                  onClick={() => {
                    if (prevNode) setActiveNodeId(prevNode.id);
                  }}
                  className="inline-flex max-w-[45%] items-center gap-1 truncate rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4 shrink-0" />
                  <span className="truncate">{prevNode ? prevNode.title : '上一节点'}</span>
                </button>

                <div className="flex items-center gap-2">
                  {!isLast ? (
                    <button
                      type="button"
                      data-testid="node-next"
                      disabled={saving}
                      onClick={() => void markAndContinue()}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {activeRead ? '下一节' : '✓ 标记已读并继续'}
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  ) : activeRead ? (
                    <Link
                      data-testid="node-quiz-link"
                      to={`/subject/${sid}/module/${mid}/quiz`}
                      className="inline-flex items-center gap-1 text-sm font-medium text-blue-600 hover:underline"
                    >
                      全部读完，去练 →
                    </Link>
                  ) : (
                    <button
                      type="button"
                      data-testid="node-next"
                      disabled={saving}
                      onClick={() => void markAndContinue()}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      ✓ 标记已读（本节完）
                    </button>
                  )}
                </div>
              </div>
            </article>

            {allRead && (
              <p
                data-testid="all-read-banner"
                className="mt-3 rounded-lg bg-emerald-50 px-4 py-2 text-xs text-emerald-700"
              >
                ✅ 本关全部节点已读完，「学」条件达成。
                <Link to={`/subject/${sid}/module/${mid}/quiz`} className="ml-1 underline">
                  进入「练」完成客观题 →
                </Link>
              </p>
            )}
          </div>
        </div>
      )}
    </ModuleChrome>
  );
}
