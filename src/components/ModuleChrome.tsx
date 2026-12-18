import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import { EmptyState } from '@shared/core/components/EmptyState';
import { LoadingSpinner } from '@shared/core/components/LoadingSpinner';
import {
  PROGRESS_EVENT,
  contentPath,
  fetchJson,
  getProgressStore,
  loadCurriculum,
  recordKey,
  TIER_LABEL,
  type StageKey,
} from '../storage';
import { subjectColor } from '../lib/subjectColor';
import type { DepthTier, LessonNode, ModuleConfig } from '../types';

export type ModuleStage = StageKey;

interface ModuleChromeProps {
  subjectId: string;
  moduleId: string;
  active: ModuleStage;
  children: ReactNode;
}

type ModuleStatus = 'not_started' | 'in_progress' | 'passed';

const STAGE_LINKS: Array<{ key: ModuleStage; label: string; hint: string }> = [
  { key: 'learn', label: '📖 学', hint: '节点内容' },
  { key: 'quiz', label: '✍️ 练', hint: '客观题' },
  { key: 'subjective', label: '🗣️ 考', hint: '主观题' },
  { key: 'task', label: '🛠️ 做', hint: '实践任务' },
  { key: 'milestone', label: '🏁 过', hint: '里程碑' },
];

/** 四步（学/练/考/做）↔ 里程碑条件固定顺序 */
const STEP_TABS: ModuleStage[] = ['learn', 'quiz', 'subjective', 'task'];

const DEPTH_BADGE: Record<DepthTier, string> = {
  deep: 'bg-indigo-600 text-white',
  standard: 'bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-200',
  overview: 'bg-slate-100 text-slate-500 ring-1 ring-inset ring-slate-200',
};

const STATUS_META: Record<ModuleStatus, { text: string; cls: string }> = {
  not_started: { text: '未开始', cls: 'bg-slate-100 text-slate-500' },
  in_progress: { text: '进行中', cls: 'bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-200' },
  passed: { text: '已通关', cls: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200' },
};

type ChromeState =
  | { status: 'loading' }
  | { status: 'unavailable'; message: string }
  | {
      status: 'ready';
      key: string;
      subjectTitle: string;
      meta: ModuleConfig;
      moduleStatus: ModuleStatus;
      met: Record<ModuleStage, boolean>;
    };

function textOrDash(value: unknown): string {
  if (typeof value === 'string' && value.trim().length > 0) return value;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '—';
}

export default function ModuleChrome({ subjectId, moduleId, active, children }: ModuleChromeProps) {
  const store = useMemo(() => getProgressStore(), []);
  const moduleKey = recordKey(subjectId, moduleId);
  const [reloadKey, setReloadKey] = useState(0);
  const [state, setState] = useState<ChromeState>({ status: 'loading' });

  useEffect(() => {
    const onProgressChanged = () => setReloadKey((key) => key + 1);
    window.addEventListener(PROGRESS_EVENT, onProgressChanged);
    return () => window.removeEventListener(PROGRESS_EVENT, onProgressChanged);
  }, []);

  useEffect(() => {
    let alive = true;
    const key = `${subjectId}/${moduleId}`;
    setState((prev) => (prev.status === 'ready' && prev.key === key ? prev : { status: 'loading' }));
    Promise.all([
      loadCurriculum(),
      fetchJson<ModuleConfig>(contentPath(subjectId, moduleId, 'meta')),
      fetchJson<LessonNode[]>(contentPath(subjectId, moduleId, 'nodes')).catch(() => [] as LessonNode[]),
      store.listReadNodes(moduleKey).catch(() => [] as string[]),
      store.listQuizRecords(moduleKey).catch(() => []),
      store.listSubjectives(moduleKey).catch(() => []),
      store.listTasksRecords(moduleKey).catch(() => []),
    ])
      .then(([curriculum, meta, nodes, readNodes, quizzes, subjectives, tasks]) => {
        if (!alive) return;
        const subject = curriculum.subjects?.find((item) => item.id === subjectId);
        if (!subject) {
          setState({ status: 'unavailable', message: `未找到课题「${subjectId}」` });
          return;
        }
        const readSet = new Set(readNodes);
        const readCount = nodes.filter((node) => readSet.has(node.id)).length;
        const readAll = nodes.length > 0 && readCount === nodes.length;
        const quizPassed = quizzes.some((record) => record.score >= meta.passScore);
        const subjectiveMet = subjectives.length > 0;
        const taskMet = tasks.length > 0;
        const passed = readAll && quizPassed && subjectiveMet && taskMet;
        const started =
          readNodes.length > 0 || quizzes.length > 0 || subjectives.length > 0 || tasks.length > 0;
        const moduleStatus: ModuleStatus = passed ? 'passed' : started ? 'in_progress' : 'not_started';
        setState({
          status: 'ready',
          key,
          subjectTitle: subject.title,
          meta,
          moduleStatus,
          met: {
            learn: readAll,
            quiz: quizPassed,
            subjective: subjectiveMet,
            task: taskMet,
            milestone: passed,
          },
        });
      })
      .catch((err: unknown) => {
        if (alive) {
          setState({
            status: 'unavailable',
            message: err instanceof Error ? err.message : String(err),
          });
        }
      });
    return () => {
      alive = false;
    };
  }, [subjectId, moduleId, store, moduleKey, reloadKey]);

  if (state.status === 'loading') {
    return (
      <div
        data-testid="module-chrome"
        className="subject-tint mx-auto max-w-5xl space-y-4 px-4 py-6"
      >
        <LoadingSpinner message="正在加载模块信息…" />
      </div>
    );
  }

  if (state.status === 'unavailable') {
    return (
      <div
        data-testid="module-chrome"
        className="subject-tint mx-auto max-w-5xl space-y-4 px-4 py-6"
      >
        <EmptyState
          title="模块信息不可用"
          description={`无法加载模块 ${subjectId}/${moduleId} 的信息：${state.message}`}
          action={
            <div className="flex flex-wrap items-center justify-center gap-3 text-sm">
              <Link to={`/subject/${subjectId}`} className="text-blue-600 hover:underline">
                返回课题页
              </Link>
              <Link to="/" className="text-blue-600 hover:underline">
                返回首页
              </Link>
            </div>
          }
        />
      </div>
    );
  }

  const { meta, subjectTitle, moduleStatus, met } = state;
  const color = subjectColor(subjectId);
  const seqText = Number.isFinite(meta.seq) ? String(meta.seq) : '—';
  const titleText = textOrDash(meta.title);
  const codeText = textOrDash(meta.code);
  const descText = textOrDash(meta.desc);
  const depthText = textOrDash(meta.depth);
  const tierText = meta.aiTier ? TIER_LABEL[meta.aiTier] ?? '—' : '—';
  const weightText = textOrDash(meta.weight);
  const passText = textOrDash(meta.passScore);
  const statusMeta = STATUS_META[moduleStatus];
  const depthBadge = meta.depth ? DEPTH_BADGE[meta.depth] : DEPTH_BADGE.overview;

  return (
    <div
      data-testid="module-chrome"
      className="subject-tint mx-auto max-w-5xl space-y-4 px-4 py-6"
      style={{ ['--sc' as string]: color }}
    >
      <nav aria-label="面包屑" className="flex flex-wrap items-center gap-2 text-sm text-slate-500">
        <Link
          to={`/subject/${subjectId}`}
          className="inline-flex items-center gap-1 hover:text-blue-600"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> {subjectTitle}
        </Link>
        <span>/</span>
        <span className="text-slate-700">模块 {seqText}</span>
      </nav>

      <header data-testid="module-header-card" className="card overflow-hidden">
        <div className="flex items-stretch">
          <div
            data-testid="module-color-stripe"
            className="w-1.5 shrink-0"
            style={{ background: color }}
          />
          <div className="min-w-0 flex-1 px-5 py-4">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-bold text-slate-900">
                {seqText}. {titleText}
              </h1>
              <span
                title="深度档位"
                className={`inline-flex items-center rounded px-1.5 py-0.5 text-xs font-semibold ${depthBadge}`}
              >
                深度 {depthText}
              </span>
              <span className="inline-flex items-center rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-600">
                {tierText}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium ${statusMeta.cls}`}
              >
                {moduleStatus === 'passed' && <CheckCircle2 className="h-3 w-3" aria-hidden="true" />}
                {statusMeta.text}
              </span>
              {meta.contentStatus === 'draft' && (
                <span className="inline-flex items-center rounded bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-700">
                  草稿
                </span>
              )}
            </div>
            <p className="mt-1 text-sm text-slate-500">{descText}</p>
            <p className="mt-0.5 text-xs font-medium text-slate-400">
              覆盖技能：{codeText} · 权重 {weightText} · 及格 {passText} 分
            </p>

            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5">
              <span className="text-xs text-slate-400">四步状态：</span>
              {STEP_TABS.map((tab) => {
                const metaTab = STAGE_LINKS.find((item) => item.key === tab);
                const done = met[tab];
                return (
                  <Link
                    key={tab}
                    to={`/subject/${subjectId}/module/${moduleId}/${tab}`}
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors ${
                      done
                        ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                        : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${done ? 'bg-emerald-500' : 'bg-slate-300'}`}
                    />
                    {metaTab?.label}
                  </Link>
                );
              })}
              <span className="text-[11px] text-slate-300">通关 = 四步全部达成后点亮</span>
            </div>
          </div>
        </div>

        <nav
          aria-label="模块阶段"
          className="flex overflow-x-auto border-t border-slate-100 px-2"
        >
          {STAGE_LINKS.map((stage) => {
            const isActive = stage.key === active;
            const done = met[stage.key];
            return (
              <Link
                key={stage.key}
                to={`/subject/${subjectId}/module/${moduleId}/${stage.key}`}
                aria-current={isActive ? 'page' : undefined}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800'
                }`}
              >
                {stage.label}
                <span className="hidden text-[11px] font-normal text-slate-400 sm:inline">
                  {stage.hint}
                </span>
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 rounded-full ${done ? 'bg-emerald-500' : 'bg-slate-200'}`}
                  title={done ? '条件已达成' : '条件未达成'}
                />
              </Link>
            );
          })}
        </nav>
      </header>

      {children}
    </div>
  );
}
