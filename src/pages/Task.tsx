import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { ModuleConfig, Task as TaskItem } from '../types';
import { contentPath, fetchJson, getProgressStore, recordKey } from '../storage';
import ModuleChrome from '../components/ModuleChrome';

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; meta: ModuleConfig; items: TaskItem[] };

const MODE_LABEL: Record<TaskItem['mode'], string> = {
  deliverable: '交付物任务',
  practice: '练习任务',
  experiment: '实验任务',
};

function ListBlock({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="space-y-1">
      <p className="font-medium text-slate-700">{title}</p>
      <ul className="list-disc space-y-1 pl-5 text-slate-600">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

export default function TaskPage() {
  const { sid = '', mid = '' } = useParams();
  const store = useMemo(() => getProgressStore(), []);
  const moduleKey = recordKey(sid, mid);

  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [reloadKey, setReloadKey] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  const [textByItem, setTextByItem] = useState<Record<string, string>>({});
  const [submittedItem, setSubmittedItem] = useState<string | null>(null);
  const [failedItem, setFailedItem] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setState({ status: 'loading' });
    Promise.all([
      fetchJson<ModuleConfig>(contentPath(sid, mid, 'meta')),
      fetchJson<TaskItem[]>(contentPath(sid, mid, 'tasks')),
    ])
      .then(async ([meta, items]) => {
        if (!alive) return;
        const records = await store.listTasksRecords(moduleKey).catch(() => []);
        if (!alive) return;
        setState({ status: 'ready', meta, items });
        const texts: Record<string, string> = {};
        for (const record of records) {
          texts[record.taskId] = record.deliverables;
        }
        setTextByItem(texts);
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

  const submit = async (item: TaskItem) => {
    try {
      await store.addTaskRecord({
        module: moduleKey,
        taskId: item.id,
        deliverables: textByItem[item.id] ?? '',
      });
      setSubmittedItem(item.id);
      setFailedItem(null);
    } catch {
      setSubmittedItem(null);
      setFailedItem(item.id);
    }
  };

  if (state.status === 'loading') {
    return (
      <ModuleChrome subjectId={sid} moduleId={mid} active="task">
        <section className="card space-y-2 p-4">
          <p className="text-sm text-slate-500">正在加载实践任务数据…</p>
        </section>
      </ModuleChrome>
    );
  }

  if (state.status === 'error') {
    return (
      <ModuleChrome subjectId={sid} moduleId={mid} active="task">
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

  return (
    <ModuleChrome subjectId={sid} moduleId={mid} active="task">
      <section className="space-y-4">
        <p className="text-sm text-slate-500">
          按「AI 工作流 → 交付物 → 人工验收清单」完成任务并提交。
        </p>

      <div className="space-y-3">
        {state.items.map((item, index) => {
          const open = openId === item.id;
          const plain = index === 0;
          return (
            <article key={item.id} className="rounded border border-slate-200 bg-white">
              <div className="flex items-center justify-between gap-2 p-4">
                <div className="space-y-1">
                  <p className="font-medium">{item.title}</p>
                  <p className="text-xs text-slate-500">{MODE_LABEL[item.mode]}</p>
                </div>
                <button
                  type="button"
                  data-testid={plain ? 'task-open' : `task-open-${item.id}`}
                  onClick={() => setOpenId(open ? null : item.id)}
                  aria-expanded={open}
                  className="shrink-0 rounded border border-slate-300 px-3 py-1 text-sm hover:bg-slate-100"
                >
                  {open ? '收起' : '展开任务'}
                </button>
              </div>
              {open && (
                <div className="space-y-4 border-t border-slate-100 p-4 text-sm">
                  <p className="text-slate-600">{item.desc}</p>
                  <ListBlock title="AI 工作流" items={item.aiWorkflow} />
                  <ListBlock title="交付物" items={item.deliverables} />
                  <ListBlock title="人工验收清单" items={item.humanCheck} />
                  <p className="rounded bg-slate-50 p-2 text-xs text-slate-500">
                    验收提示：{item.evaluateHint}
                  </p>
                  <div className="space-y-1">
                    <p className="font-medium text-slate-700">提交交付物说明</p>
                    <textarea
                      data-testid={plain ? 'task-submit' : `task-submit-${item.id}`}
                      value={textByItem[item.id] ?? ''}
                      onChange={(event) =>
                        setTextByItem((prev) => ({ ...prev, [item.id]: event.target.value }))
                      }
                      rows={3}
                      placeholder="写下你的交付物内容或链接…"
                      className="w-full rounded border border-slate-300 p-2 text-sm"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      data-testid={plain ? 'task-submit-button' : `task-submit-button-${item.id}`}
                      onClick={() => submit(item)}
                      className="rounded bg-blue-600 px-4 py-2 text-white hover:bg-blue-700"
                    >
                      提交任务
                    </button>
                    {submittedItem === item.id && (
                      <span data-testid="task-saved" className="text-green-700">
                        已提交
                      </span>
                    )}
                    {failedItem === item.id && (
                      <span className="text-amber-700">未保存，可导出草稿</span>
                    )}
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>

      <div className="flex flex-wrap gap-3 text-sm">
        <Link
          to={`/subject/${sid}/module/${mid}/milestone`}
          className="rounded bg-blue-600 px-4 py-2 text-white hover:bg-blue-700"
        >
          查看里程碑
        </Link>
        <Link to={`/subject/${sid}`} className="rounded border border-slate-300 px-4 py-2 hover:bg-slate-100">
          返回课题页
        </Link>
      </div>
      </section>
    </ModuleChrome>
  );
}
