import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
} from 'recharts';
import type { CurriculumIndex } from '../types';
import { getProgressStore, loadCurriculum } from '../storage';
import { buildMonthGrid, buildStatsSnapshot, type StatsSnapshot } from '../lib/stats';

const PATH_LABEL: Record<string, string> = { a: '职场新人', b: '中层管理者', c: '转型/迷茫期' };
const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'];

interface FirstModule {
  sid: string;
  mid: string;
  title: string;
}

interface ReadyData {
  snapshot: StatsSnapshot;
  path: string | null;
  firstModule: FirstModule | null;
}

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: ReadyData };

function firstModuleOf(curriculum: CurriculumIndex | null): FirstModule | null {
  if (!curriculum) return null;
  for (const subject of curriculum.subjects) {
    const mod = [...subject.modules].sort((a, b) => a.seq - b.seq)[0];
    if (mod) return { sid: subject.id, mid: mod.id, title: mod.title };
  }
  return null;
}

export default function Stats() {
  const store = useMemo(() => getProgressStore(), []);
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [reloadKey, setReloadKey] = useState(0);
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), monthIndex: now.getMonth() };
  });

  useEffect(() => {
    let alive = true;
    setState({ status: 'loading' });
    Promise.all([
      store.listQuizRecords(),
      store.listSubjectives(),
      store.listTasksRecords(),
      store.listCheckins(),
      store.getSetting<string>('path').catch(() => undefined),
      loadCurriculum().catch(() => null),
    ])
      .then(([quizzes, subjectives, tasks, checkins, path, curriculum]) => {
        if (!alive) return;
        setState({
          status: 'ready',
          data: {
            snapshot: buildStatsSnapshot({
              curriculum,
              quizRecords: quizzes,
              subjectives,
              taskRecords: tasks,
              checkins,
            }),
            path: path ?? null,
            firstModule: firstModuleOf(curriculum),
          },
        });
      })
      .catch((err: unknown) => {
        if (alive) {
          setState({ status: 'error', message: err instanceof Error ? err.message : String(err) });
        }
      });
    return () => {
      alive = false;
    };
  }, [reloadKey, store]);

  const shiftMonth = (delta: number) => {
    setMonth(({ year, monthIndex }) => {
      const shifted = new Date(Date.UTC(year, monthIndex + delta, 1));
      return { year: shifted.getUTCFullYear(), monthIndex: shifted.getUTCMonth() };
    });
  };

  return (
    <section data-testid="stats-page" className="mx-auto max-w-3xl space-y-4 px-4 py-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold">学习统计</h1>
        <p className="text-sm text-slate-500">
          数据全部来自浏览器本地存储；清理站点数据后会归零。六维雷达按固定 0–100 刻度展示。
        </p>
      </header>

      {state.status === 'loading' && <p className="text-sm text-slate-500">正在汇总学习记录…</p>}

      {state.status === 'error' && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 rounded border border-red-300 bg-red-50 p-4 text-sm text-red-700"
        >
          <span>学习记录读取失败：{state.message}</span>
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
          {!state.data.snapshot.curriculumLoaded && (
            <p
              data-testid="stats-curriculum-warning"
              className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800"
            >
              课程索引加载失败，覆盖、练习、任务、深度等依赖索引的维度暂按 0 展示；学习记录本身不受影响。
            </p>
          )}

          {!state.data.snapshot.hasAnyRecord && (
            <div
              data-testid="stats-empty"
              className="flex flex-wrap items-center gap-3 rounded border border-slate-200 bg-white p-4 text-sm text-slate-600"
            >
              <span>还没有任何学习记录，六维数据全部为 0。先完成第一个模块的学习与测验吧。</span>
              <Link
                to={
                  state.data.firstModule
                    ? `/subject/${state.data.firstModule.sid}/module/${state.data.firstModule.mid}/learn`
                    : '/'
                }
                data-testid="stats-start-first"
                className="rounded bg-blue-600 px-3 py-1 text-white hover:bg-blue-700"
              >
                开始第一个模块
              </Link>
            </div>
          )}

          {state.data.snapshot.skippedRecords > 0 && (
            <p
              data-testid="stats-skipped-note"
              className="rounded border border-amber-300 bg-amber-50 p-3 text-xs text-amber-800"
            >
              部分历史数据不可读：已跳过 {state.data.snapshot.skippedRecords} 条缺少必需字段或格式非法的记录。
            </p>
          )}

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded border border-slate-200 bg-white p-4">
              <h2 className="text-base font-semibold text-slate-700">六维学习雷达</h2>
              <div data-testid="stats-radar" className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart
                    data={state.data.snapshot.radar.map((dimension) => ({
                      subject: dimension.label,
                      value: dimension.value,
                    }))}
                    outerRadius="72%"
                  >
                    <PolarGrid />
                    <PolarAngleAxis dataKey="subject" />
                    <PolarRadiusAxis angle={90} domain={[0, 100]} tickCount={5} />
                    <Radar dataKey="value" stroke="#2563eb" fill="#3b82f6" fillOpacity={0.35} />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
              <ul className="mt-2 space-y-1">
                {state.data.snapshot.radar.map((dimension) => (
                  <li
                    key={dimension.key}
                    data-testid={`radar-item-${dimension.key}`}
                    className="flex flex-wrap items-baseline justify-between gap-2 rounded bg-slate-50 px-2 py-1 text-xs"
                  >
                    <span className="font-medium text-slate-700">
                      {dimension.label}
                      <span
                        data-testid={`radar-value-${dimension.key}`}
                        className="ml-1 font-normal text-slate-400"
                      >
                        {dimension.value}
                      </span>
                    </span>
                    <span className="text-slate-500">{dimension.detail}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-slate-400">
                口径：覆盖=有学习记录的模块/模块总数；测验=平均得分；练习=主观题提交数/模块总数；
                任务=有任务提交的模块/模块总数；坚持=最长连续打卡天数/30；深度=已开始的 deep
                模块/deep 模块总数。
              </p>
            </div>

            <div className="rounded border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-700">打卡日历</h2>
                <div className="flex items-center gap-2 text-sm">
                  <button
                    type="button"
                    data-testid="calendar-prev"
                    onClick={() => shiftMonth(-1)}
                    className="rounded border border-slate-300 px-2 py-0.5 hover:bg-slate-100"
                  >
                    上月
                  </button>
                  <span data-testid="calendar-label" className="tabular-nums text-slate-600">
                    {month.year} 年 {month.monthIndex + 1} 月
                  </span>
                  <button
                    type="button"
                    data-testid="calendar-next"
                    onClick={() => shiftMonth(1)}
                    className="rounded border border-slate-300 px-2 py-0.5 hover:bg-slate-100"
                  >
                    下月
                  </button>
                </div>
              </div>
              <div
                data-testid="stats-calendar"
                className="mt-3 grid grid-cols-7 gap-1 text-center text-xs"
              >
                {WEEKDAYS.map((weekday) => (
                  <span key={weekday} className="py-1 font-medium text-slate-400">
                    {weekday}
                  </span>
                ))}
                {buildMonthGrid(month.year, month.monthIndex)
                  .flat()
                  .map((cell, index) => {
                    if (!cell.date || cell.day === null) {
                      return <span key={`blank-${index}`} className="py-1" />;
                    }
                    const checked = state.data.snapshot.checkinDates.includes(cell.date);
                    return (
                      <span
                        key={cell.date}
                        data-testid={`checkin-day-${cell.date}`}
                        data-checked={checked ? 'true' : 'false'}
                        className={`rounded py-1 tabular-nums ${
                          checked
                            ? 'bg-blue-600 font-semibold text-white'
                            : 'bg-slate-50 text-slate-500'
                        }`}
                      >
                        {cell.day}
                      </span>
                    );
                  })}
              </div>
              <p className="mt-2 text-xs text-slate-400">
                打卡在模块里程碑达成时自动记录；高亮日期表示当天至少完成一个模块通关。
              </p>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {[
              {
                testid: 'stat-quiz-count',
                label: '测验次数',
                value: `${state.data.snapshot.quizCount} 次`,
              },
              {
                testid: 'stat-recent-score',
                label: '最近得分',
                value:
                  state.data.snapshot.recentScore === null
                    ? '暂无'
                    : `${state.data.snapshot.recentScore} 分`,
              },
              {
                testid: 'stat-passed-modules',
                label: '通过模块数',
                value: `${state.data.snapshot.passedModules} 个`,
              },
              {
                testid: 'stat-subjective-count',
                label: '主观题提交数',
                value: `${state.data.snapshot.subjectiveCount} 条`,
              },
              {
                testid: 'stat-task-count',
                label: '任务提交数',
                value: `${state.data.snapshot.taskCount} 条`,
              },
              {
                testid: 'stat-checkin-days',
                label: '打卡天数',
                value: `${state.data.snapshot.checkinDays} 天`,
              },
            ].map((item) => (
              <div key={item.label} className="rounded border border-slate-200 bg-white p-4">
                <p className="text-sm text-slate-500">{item.label}</p>
                <p data-testid={item.testid} className="text-2xl font-semibold text-slate-800">
                  {item.value}
                </p>
              </div>
            ))}
          </div>

          <p data-testid="stat-path" className="text-sm text-slate-500">
            当前路径：
            {state.data.path ? PATH_LABEL[state.data.path] ?? state.data.path : '未选择'}
          </p>
        </>
      )}

      <Link to="/" className="text-sm text-blue-600 hover:underline">
        返回首页
      </Link>
    </section>
  );
}
