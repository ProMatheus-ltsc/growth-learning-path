import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { LessonNode, ModuleConfig } from '../types';
import { contentPath, fetchJson, getProgressStore, recordKey } from '../storage';
import ModuleChrome from '../components/ModuleChrome';

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | {
      status: 'ready';
      meta: ModuleConfig;
      quizScores: number[];
      quizMax: number | null;
      subjectiveCount: number;
      taskCount: number;
      readCount: number;
      nodeTotal: number;
    };

/** 本地时区当日日期（checkins.date 契约：yyyy-MM-dd） */
function todayKey(): string {
  const now = new Date();
  const month = `${now.getMonth() + 1}`.padStart(2, '0');
  const day = `${now.getDate()}`.padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

export default function Milestone() {
  const { sid = '', mid = '' } = useParams();
  const store = useMemo(() => getProgressStore(), []);
  const moduleKey = recordKey(sid, mid);

  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let alive = true;
    setState({ status: 'loading' });
    (async () => {
      try {
        const [meta, nodes, readNodes, quizzes, subjectives, tasks] = await Promise.all([
          fetchJson<ModuleConfig>(contentPath(sid, mid, 'meta')),
          fetchJson<LessonNode[]>(contentPath(sid, mid, 'nodes')),
          store.listReadNodes(moduleKey).catch(() => [] as string[]),
          store.listQuizRecords(moduleKey).catch(() => []),
          store.listSubjectives(moduleKey).catch(() => []),
          store.listTasksRecords(moduleKey).catch(() => []),
        ]);
        if (!alive) return;
        const quizScores = quizzes.map((record) => record.score);
        const readSet = new Set(readNodes);
        const readCount = nodes.filter((node) => readSet.has(node.id)).length;
        const nodeTotal = nodes.length;
        const readAll = nodeTotal > 0 && readCount === nodeTotal;
        setState({
          status: 'ready',
          meta,
          quizScores,
          quizMax: quizScores.length > 0 ? Math.max(...quizScores) : null,
          subjectiveCount: subjectives.length,
          taskCount: tasks.length,
          readCount,
          nodeTotal,
        });
        // 达标即写当日打卡（同一日期同一模块只写一次）；Stats 的打卡天数由此有值。
        // 通关四条件：学（全部节点已读）、练（测验最高分 ≥ 及格线）、考（主观题 ≥1）、做（任务 ≥1）。
        const achieved =
          readAll &&
          quizScores.length > 0 &&
          Math.max(...quizScores) >= meta.passScore &&
          subjectives.length > 0 &&
          tasks.length > 0;
        if (achieved) {
          const date = todayKey();
          store
            .listCheckins()
            .then((checkins) => {
              const existing = checkins.find((record) => record.date === date);
              if (existing && existing.modules.includes(moduleKey)) return undefined;
              return store.addCheckin(date, moduleKey);
            })
            .catch((err: unknown) => console.warn('[milestone] 打卡写入失败', err));
        }
      } catch (err: unknown) {
        if (alive) {
          setState({ status: 'error', message: err instanceof Error ? err.message : String(err) });
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [sid, mid, reloadKey, store, moduleKey]);

  if (state.status === 'loading') {
    return (
      <ModuleChrome subjectId={sid} moduleId={mid} active="milestone">
        <section className="card space-y-2 p-4">
          <p className="text-sm text-slate-500">正在汇总通关状态…</p>
        </section>
      </ModuleChrome>
    );
  }

  if (state.status === 'error') {
    return (
      <ModuleChrome subjectId={sid} moduleId={mid} active="milestone">
        <section data-testid="module-load-fallback" className="space-y-3">
          <h1 className="text-xl font-bold">模块 {sid}/{mid} 数据加载失败</h1>
          <p className="rounded border border-red-300 bg-red-50 p-4 text-sm text-red-700">
            {state.message}
          </p>
          <div className="flex flex-wrap gap-3 text-sm">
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
        </section>
      </ModuleChrome>
    );
  }

  const { meta, quizMax, quizScores, subjectiveCount, taskCount, readCount, nodeTotal } = state;
  const quizPassed = quizMax !== null && quizMax >= meta.passScore;
  const readAll = nodeTotal > 0 && readCount === nodeTotal;
  const missing: string[] = [];
  if (!readAll) missing.push(`学习（已读 ${readCount}/${nodeTotal} 节点）`);
  if (!quizPassed) missing.push('测验');
  if (subjectiveCount === 0) missing.push('主观题');
  if (taskCount === 0) missing.push('任务');
  const achieved = missing.length === 0;

  return (
    <ModuleChrome subjectId={sid} moduleId={mid} active="milestone">
      <section className="space-y-4">
        <p className="text-sm text-slate-500">
          通关条件：全部节点已读（学），且测验最高分 ≥ {meta.passScore}（练），主观题、实践任务各至少提交一次（考/做）。
        </p>

        <div
          data-testid="milestone-status"
          className={`rounded border p-4 text-sm ${
            achieved
              ? 'border-green-300 bg-green-50 text-green-800'
              : 'border-amber-300 bg-amber-50 text-amber-800'
          }`}
        >
          {achieved
            ? `已完成：全部 ${nodeTotal} 个节点已读；测验最高 ${quizMax ?? 0} 分 ≥ ${meta.passScore} 分；主观题 ${subjectiveCount} 条；任务 ${taskCount} 条。`
            : `未完成（缺：${missing.join('、')}）`}
        </div>

        <ul className="space-y-2">
          {[
            {
              label: '学习',
              status: readAll
                ? `全部节点已读（${readCount}/${nodeTotal}）`
                : `已读 ${readCount}/${nodeTotal} 个节点，还差 ${nodeTotal - readCount} 个`,
            },
            {
              label: '测验',
              status:
                quizScores.length === 0
                  ? '未作答'
                  : `已测 ${quizScores.length} 次，最高 ${quizMax ?? 0} 分（及格线 ${meta.passScore} 分）`,
            },
            { label: '主观题', status: subjectiveCount === 0 ? '未提交' : `已提交 ${subjectiveCount} 条` },
            { label: '任务', status: taskCount === 0 ? '未提交' : `已提交 ${taskCount} 条` },
            {
              label: '里程碑',
              status: achieved ? '已达成' : `未达成（缺：${missing.join('、')}）`,
            },
          ].map((item) => (
            <li
              key={item.label}
              className="flex flex-wrap items-baseline justify-between gap-2 rounded border border-slate-200 bg-white p-3 text-sm"
            >
              <span className="font-medium text-slate-700">{item.label}</span>
              <span className="text-slate-500">{item.status}</span>
            </li>
          ))}
        </ul>

        <div className="flex flex-wrap gap-3 text-sm">
          <Link
            to={`/subject/${sid}/module/${mid}/learn`}
            className="rounded border border-slate-300 px-4 py-2 hover:bg-slate-100"
          >
            回到学习页
          </Link>
          <Link to="/stats" data-testid="stats-entry" className="rounded bg-blue-600 px-4 py-2 text-white hover:bg-blue-700">
            查看学习统计
          </Link>
          <Link to={`/subject/${sid}`} className="rounded border border-slate-300 px-4 py-2 hover:bg-slate-100">
            返回课题页
          </Link>
        </div>
      </section>
    </ModuleChrome>
  );
}
