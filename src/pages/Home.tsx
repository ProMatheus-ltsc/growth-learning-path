import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import type { CurriculumIndex, CurriculumModuleMeta } from '../types';
import { getProgressStore, loadCurriculum } from '../storage';

interface PathPlan {
  id: 'a' | 'b' | 'c';
  name: string;
  summary: string;
  modules: string[];
}

// 三条路径的模块序列（7 课题 / 22 模块体系，按顺序学习）
const PATH_PLANS: PathPlan[] = [
  {
    id: 'a',
    name: '职场新人',
    summary: '先练沟通基本功与识人，再补向上沟通与情商',
    modules: ['m1', 'c1', 'l3', 'j1', 'l1', 'c2', 'j4'],
  },
  {
    id: 'b',
    name: '中层管理者',
    summary: '领导力与职场协作优先，兼顾系统决策与家庭沟通',
    modules: ['l1', 'l2', 'l3', 'c3', 'm2', 'i1', 'f1'],
  },
  {
    id: 'c',
    name: '转型/迷茫期',
    summary: '先建立系统思维，再探索职业定位与副业方向',
    modules: ['m2', 'f2', 'f4', 'j4', 'j2', 'b1', 'm3'],
  },
];

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: CurriculumIndex };

export default function Home() {
  const store = useMemo(() => getProgressStore(), []);
  const location = useLocation();
  const navigate = useNavigate();
  // 未知路由重定向时携带 notFound；只在本次挂载展示一次，并清除 history.state 避免刷新复现
  const [notFound] = useState(
    () => (location.state as { notFound?: boolean } | null)?.notFound === true,
  );
  const [state, setState] = useState<LoadState>({ status: 'loading' });

  useEffect(() => {
    if (!notFound) return;
    navigate(`${location.pathname}${location.search}`, { replace: true, state: null });
  }, [notFound, navigate, location.pathname, location.search]);
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);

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

  useEffect(() => {
    let alive = true;
    store
      .getSetting<string>('path')
      .then((value) => {
        if (alive && value) setSelectedPath(value);
      })
      .catch(() => {
        // 本地存储不可用时路径选择仍可点击，只是不持久化
      });
    return () => {
      alive = false;
    };
  }, [store]);

  const moduleByCode = useMemo(() => {
    const map = new Map<string, CurriculumModuleMeta & { subjectId: string }>();
    if (state.status === 'ready') {
      for (const subject of state.data.subjects) {
        for (const mod of subject.modules) map.set(mod.id, { ...mod, subjectId: subject.id });
      }
    }
    return map;
  }, [state]);

  const choosePath = (id: string) => {
    setSelectedPath(id);
    store.setSetting('path', id).catch(() => {
      // 持久化失败不阻断浏览
    });
  };

  return (
    <section data-testid="home-path-picker" className="mx-auto max-w-4xl space-y-8 px-4 py-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold">AI 时代成长学习路径</h1>
        <p className="text-sm text-slate-500">
          先选一条路径，再按课题模块逐关学习；也可以直接点击路径里的模块进入。学习进度保存在浏览器本地。
        </p>
      </header>

      {notFound && (
        <p
          role="alert"
          data-testid="not-found-banner"
          className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800"
        >
          页面不存在，已返回首页。
        </p>
      )}

      {state.status === 'loading' && <p className="text-sm text-slate-500">正在加载课程数据…</p>}

      {state.status === 'error' && (
        <div
          role="alert"
          data-testid="home-error"
          className="flex flex-wrap items-center gap-3 rounded border border-red-300 bg-red-50 p-4 text-sm text-red-700"
        >
          <span>课程数据加载失败：{state.message}</span>
          <button
            type="button"
            onClick={() => setReloadKey((key) => key + 1)}
            className="rounded border border-red-400 px-3 py-1 hover:bg-red-100"
          >
            重试
          </button>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        {PATH_PLANS.map((plan) => {
          const selected = selectedPath === plan.id;
          const testId = `path-${plan.id.toUpperCase()}`;
          const first = moduleByCode.get(plan.modules[0]);
          return (
            <div
              key={plan.id}
              data-testid={`path-card-${plan.id.toUpperCase()}`}
              className={`flex flex-col gap-3 rounded border p-4 transition ${
                selected
                  ? 'border-blue-500 bg-blue-50 shadow-sm'
                  : 'border-slate-200 bg-white hover:border-blue-300'
              }`}
            >
              <button
                type="button"
                data-testid={testId}
                aria-pressed={selected}
                onClick={() => choosePath(plan.id)}
                className="flex w-full flex-col gap-2 text-left"
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="font-semibold">
                    路径 {plan.id.toUpperCase()} · {plan.name}
                  </span>
                  {selected && (
                    <span className="shrink-0 text-xs font-medium text-blue-600">已选择</span>
                  )}
                </span>
                <span className="text-sm text-slate-500">{plan.summary}</span>
              </button>

              <ol className="flex flex-col gap-1">
                {plan.modules.map((mid, index) => {
                  const meta = moduleByCode.get(mid);
                  const code = meta?.code ?? mid.toUpperCase();
                  return (
                    <li key={mid}>
                      {meta ? (
                        <Link
                          to={`/subject/${meta.subjectId}/module/${mid}/learn`}
                          data-testid={`path-${plan.id.toUpperCase()}-module-${mid}`}
                          title={meta.title}
                          className="group flex items-center gap-2 rounded px-1.5 py-1 text-sm transition hover:bg-blue-50"
                        >
                          <span className="w-4 shrink-0 text-xs tabular-nums text-slate-400">
                            {index + 1}
                          </span>
                          <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-600 group-hover:bg-blue-100 group-hover:text-blue-700">
                            {code}
                          </span>
                          <span className="min-w-0 flex-1 truncate text-slate-700 group-hover:text-blue-700">
                            {meta.title}
                          </span>
                        </Link>
                      ) : (
                        <span className="flex items-center gap-2 px-1.5 py-1 text-sm text-slate-400">
                          <span className="w-4 shrink-0 text-xs tabular-nums">{index + 1}</span>
                          <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-500">
                            {code}
                          </span>
                          <span className="min-w-0 flex-1 truncate">
                            {state.status === 'error' ? '模块未加载' : '加载中…'}
                          </span>
                        </span>
                      )}
                    </li>
                  );
                })}
              </ol>

              {first ? (
                <Link
                  to={`/subject/${first.subjectId}/module/${first.id}/learn`}
                  data-testid={`path-${plan.id.toUpperCase()}-start`}
                  className="mt-auto inline-flex items-center justify-center rounded border border-blue-500 px-3 py-1.5 text-sm font-medium text-blue-600 transition hover:bg-blue-600 hover:text-white"
                >
                  从第 1 关开始
                </Link>
              ) : (
                <span className="mt-auto rounded border border-slate-200 px-3 py-1.5 text-center text-sm text-slate-400">
                  从第 1 关开始
                </span>
              )}
            </div>
          );
        })}
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">七个课题</h2>
        {state.status === 'ready' && (
          <div className="grid gap-4 md:grid-cols-3">
            {state.data.subjects.map((subject) => (
              <Link
                key={subject.id}
                to={`/subject/${subject.id}`}
                data-testid={`subject-${subject.id}`}
                className="flex flex-col gap-1 rounded border border-slate-200 bg-white p-4 transition hover:border-blue-300"
              >
                <span className="font-semibold">{subject.title}</span>
                <span className="text-sm text-slate-500">
                  {subject.modules.length > 0
                    ? `${subject.modules.length} 个模块`
                    : '暂无内容'}
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>
    </section>
  );
}
