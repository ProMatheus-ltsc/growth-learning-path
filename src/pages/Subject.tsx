import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { AITier, CurriculumIndex, CurriculumModuleMeta, DepthTier } from '../types';
import { loadCurriculum } from '../storage';

const DEPTH_LABEL: Record<DepthTier, string> = { deep: '深读', standard: '标准', overview: '概览' };
const TIER_LABEL: Record<AITier, string> = {
  delegate: 'AI 代劳',
  collaborate: '人机协作',
  human: '人独立完成',
};

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: CurriculumIndex };

function ModuleCard({ sid, mod }: { sid: string; mod: CurriculumModuleMeta }) {
  return (
    <Link
      to={`/subject/${sid}/module/${mod.id}/learn`}
      data-testid={`module-${mod.id}`}
      className="flex flex-col gap-2 rounded border border-slate-200 bg-white p-4 transition hover:border-blue-300"
    >
      <span className="flex items-baseline justify-between gap-2">
        <span className="font-semibold">{mod.title}</span>
        <span className="text-xs text-slate-500">{mod.code}</span>
      </span>
      <span className="flex flex-wrap gap-1 text-xs">
        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-600">
          {DEPTH_LABEL[mod.depth]}
        </span>
        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-600">
          {TIER_LABEL[mod.aiTier]}
        </span>
        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-600">
          及格 {mod.passScore}
        </span>
        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-600">权重 {mod.weight}</span>
        {mod.contentStatus === 'draft' && (
          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-amber-700">草稿</span>
        )}
      </span>
      <span className="text-sm text-slate-500">{mod.desc}</span>
    </Link>
  );
}

export default function Subject() {
  const { sid = '' } = useParams();
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let alive = true;
    setState({ status: 'loading' });
    loadCurriculum()
      .then((data) => {
        if (alive) setState({ status: 'ready', data });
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

  const subject = state.status === 'ready' ? state.data.subjects.find((s) => s.id === sid) : undefined;

  return (
    <section data-testid="subject-page" className="mx-auto max-w-4xl space-y-4 px-4 py-6">
      <nav className="text-sm text-slate-500">
        <Link to="/" className="hover:text-blue-600">
          首页
        </Link>
        <span className="mx-1">/</span>
        <span>课题 {sid}</span>
      </nav>

      {state.status === 'loading' && <p className="text-sm text-slate-500">正在加载课题数据…</p>}

      {state.status === 'error' && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 rounded border border-red-300 bg-red-50 p-4 text-sm text-red-700"
        >
          <span>课题数据加载失败：{state.message}</span>
          <button
            type="button"
            onClick={() => setReloadKey((key) => key + 1)}
            className="rounded border border-red-400 px-3 py-1 hover:bg-red-100"
          >
            重试
          </button>
        </div>
      )}

      {state.status === 'ready' && !subject && (
        <div className="space-y-2 rounded border border-amber-300 bg-amber-50 p-4 text-sm text-amber-800">
          <p>未找到课题「{sid}」。</p>
          <Link to="/" className="text-blue-600 hover:underline">
            返回首页
          </Link>
        </div>
      )}

      {subject && (
        <>
          <header className="space-y-1">
            <h1 className="text-2xl font-bold">{subject.title}</h1>
            <p className="text-sm text-slate-500">
              共 {subject.modules.length} 个模块，按顺序学习；标记为「草稿」的模块内容仍在补齐。
            </p>
          </header>
          {subject.modules.length === 0 ? (
            <p className="rounded border border-slate-200 bg-white p-4 text-sm text-slate-500">
              暂无内容
            </p>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {subject.modules.map((mod) => (
                <ModuleCard key={mod.id} sid={subject.id} mod={mod} />
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
