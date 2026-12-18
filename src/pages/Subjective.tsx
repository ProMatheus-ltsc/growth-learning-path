import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { ModuleConfig, Subjective as SubjectiveItem } from '../types';
import { contentPath, fetchJson, getProgressStore, recordKey } from '../storage';
import { detectVoiceCapability } from '../lib/voice';
import ModuleChrome from '../components/ModuleChrome';

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; meta: ModuleConfig; items: SubjectiveItem[] };

const MODE_LABEL: Record<SubjectiveItem['mode'], string> = {
  text: '文本作答',
  voice: '语音作答',
  dialog: '对话练习',
};

export default function SubjectivePage() {
  const { sid = '', mid = '' } = useParams();
  const store = useMemo(() => getProgressStore(), []);
  const moduleKey = recordKey(sid, mid);

  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [reloadKey, setReloadKey] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  const [checkedByItem, setCheckedByItem] = useState<Record<string, string[]>>({});
  const [noteByItem, setNoteByItem] = useState<Record<string, string>>({});
  const [savedItem, setSavedItem] = useState<string | null>(null);
  const [failedItem, setFailedItem] = useState<string | null>(null);
  const [scoreByItem, setScoreByItem] = useState<Record<string, number>>({});
  // 录音能力在进入页面时探测并记录；缺失时 voice 条目降级为文本作答。
  const [voiceCapability] = useState(() => detectVoiceCapability());

  useEffect(() => {
    if (!voiceCapability.supported) {
      console.warn(
        `[subjective] 录音能力不可用，voice 条目降级为文本作答：${voiceCapability.reason}`,
      );
    }
  }, [voiceCapability]);

  useEffect(() => {
    let alive = true;
    setState({ status: 'loading' });
    Promise.all([
      fetchJson<ModuleConfig>(contentPath(sid, mid, 'meta')),
      fetchJson<SubjectiveItem[]>(contentPath(sid, mid, 'subjectives')),
    ])
      .then(async ([meta, items]) => {
        if (!alive) return;
        const records = await store.listSubjectives(moduleKey).catch(() => []);
        if (!alive) return;
        setState({ status: 'ready', meta, items });
        const notes: Record<string, string> = {};
        const checked: Record<string, string[]> = {};
        const scores: Record<string, number> = {};
        for (const record of records) {
          notes[record.itemId] = record.note;
          checked[record.itemId] = record.checkedPoints;
          scores[record.itemId] = record.score;
        }
        setNoteByItem(notes);
        setCheckedByItem(checked);
        setScoreByItem(scores);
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

  const saveScore = async (item: SubjectiveItem, score: number) => {
    try {
      await store.addSubjective({
        module: moduleKey,
        itemId: item.id,
        checkedPoints: checkedByItem[item.id] ?? [],
        note: noteByItem[item.id] ?? '',
        score,
      });
      setSavedItem(item.id);
      setFailedItem(null);
      setScoreByItem((prev) => ({ ...prev, [item.id]: score }));
    } catch {
      setSavedItem(null);
      setFailedItem(item.id);
    }
  };

  const togglePoint = (item: SubjectiveItem, point: string) => {
    setCheckedByItem((prev) => {
      const current = prev[item.id] ?? [];
      const next = current.includes(point)
        ? current.filter((value) => value !== point)
        : [...current, point];
      return { ...prev, [item.id]: next };
    });
  };

  if (state.status === 'loading') {
    return (
      <ModuleChrome subjectId={sid} moduleId={mid} active="subjective">
        <section className="card space-y-2 p-4">
          <p className="text-sm text-slate-500">正在加载主观题数据…</p>
        </section>
      </ModuleChrome>
    );
  }

  if (state.status === 'error') {
    return (
      <ModuleChrome subjectId={sid} moduleId={mid} active="subjective">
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
    <ModuleChrome subjectId={sid} moduleId={mid} active="subjective">
      <section className="space-y-4">
        <p className="text-sm text-slate-500">
          按评分点逐条自评 1–5 分；提交记录保存在浏览器本地。
        </p>

      <div className="space-y-3">
        {state.items.map((item, index) => {
          const open = openId === item.id;
          return (
            <article key={item.id} className="rounded border border-slate-200 bg-white">
              <div className="flex items-center justify-between gap-2 p-4">
                <div className="space-y-1">
                  <p className="font-medium">{item.title}</p>
                  <p className="text-xs text-slate-500">
                    {MODE_LABEL[item.mode]}
                    {item.mode === 'voice' && (
                      <span
                        data-testid={`voice-mode-status-${item.id}`}
                        className={voiceCapability.supported ? 'text-green-700' : 'text-amber-700'}
                      >
                        {voiceCapability.supported
                          ? '（录音能力可用，本页以文本记录作答）'
                          : '（当前环境不支持录音，已降级为文本）'}
                      </span>
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  data-testid={index === 0 ? 'subjective-open' : `subjective-open-${item.id}`}
                  onClick={() => setOpenId(open ? null : item.id)}
                  aria-expanded={open}
                  className="shrink-0 rounded border border-slate-300 px-3 py-1 text-sm hover:bg-slate-100"
                >
                  {open ? '收起' : '展开作答'}
                </button>
              </div>
              {open && (
                <div className="space-y-4 border-t border-slate-100 p-4 text-sm">
                  {item.mode === 'voice' &&
                    (voiceCapability.supported ? (
                      <p
                        data-testid="voice-supported-note"
                        className="rounded border border-green-300 bg-green-50 p-2 text-xs text-green-800"
                      >
                        已检测到录音能力（MediaRecorder 可用）；本页以文本记录作答要点，录音不会上传。
                      </p>
                    ) : (
                      <p
                        data-testid="voice-degraded-note"
                        className="rounded border border-amber-300 bg-amber-50 p-2 text-xs text-amber-800"
                      >
                        当前环境不支持录音（{voiceCapability.reason}），已降级为文本作答。
                      </p>
                    ))}
                  <p className="text-slate-600">{item.scenario}</p>
                  <div className="space-y-1">
                    <p className="font-medium text-slate-700">评分点自评</p>
                    {item.points.map((point) => (
                      <label key={point} className="flex items-start gap-2 text-slate-600">
                        <input
                          type="checkbox"
                          checked={(checkedByItem[item.id] ?? []).includes(point)}
                          onChange={() => togglePoint(item, point)}
                          className="mt-1"
                        />
                        <span>{point}</span>
                      </label>
                    ))}
                  </div>
                  <div className="space-y-1">
                    <p className="font-medium text-slate-700">作答笔记</p>
                    <textarea
                      value={noteByItem[item.id] ?? ''}
                      onChange={(event) =>
                        setNoteByItem((prev) => ({ ...prev, [item.id]: event.target.value }))
                      }
                      rows={3}
                      placeholder="记录你的作答要点…"
                      className="w-full rounded border border-slate-300 p-2 text-sm"
                    />
                  </div>
                  <details className="rounded bg-slate-50 p-2">
                    <summary className="cursor-pointer text-slate-600">参考解析</summary>
                    <p className="markdown-body mt-2">{item.reference}</p>
                  </details>
                  <div className="space-y-1 rounded bg-slate-50 p-2 text-xs text-slate-600">
                    <p>AI 可以做：{item.aiAssist.canDo}</p>
                    <p>AI 不能做：{item.aiAssist.cannotDo}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-slate-600">自评打分：</span>
                    {[1, 2, 3, 4, 5].map((score) => (
                      <button
                        key={score}
                        type="button"
                        data-testid={`self-score-${score}`}
                        onClick={() => saveScore(item, score)}
                        className={`rounded border px-3 py-1 ${
                          scoreByItem[item.id] === score
                            ? 'border-blue-500 bg-blue-50 text-blue-700'
                            : 'border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        {score}
                      </button>
                    ))}
                    {savedItem === item.id && (
                      <span data-testid="subjective-saved" className="text-green-700">
                        已保存
                      </span>
                    )}
                    {failedItem === item.id && (
                      <span className="text-amber-700">未保存，可导出草稿</span>
                    )}
                  </div>
                  {scoreByItem[item.id] !== undefined && savedItem !== item.id && (
                    <p className="text-xs text-slate-500">最近一次自评：{scoreByItem[item.id]} 分</p>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>

      <div className="flex flex-wrap gap-3 text-sm">
        <Link
          to={`/subject/${sid}/module/${mid}/task`}
          className="rounded bg-blue-600 px-4 py-2 text-white hover:bg-blue-700"
        >
          继续实践任务
        </Link>
        <Link to={`/subject/${sid}`} className="rounded border border-slate-300 px-4 py-2 hover:bg-slate-100">
          返回课题页
        </Link>
      </div>
      </section>
    </ModuleChrome>
  );
}
