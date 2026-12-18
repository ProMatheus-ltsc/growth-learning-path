import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { ModuleConfig, Question } from '../types';
import {
  TIER_LABEL,
  contentPath,
  fetchJson,
  getProgressStore,
  recordKey,
} from '../storage';
import { filterValidQuestions } from '../lib/quiz';
import ModuleChrome from '../components/ModuleChrome';

const QUESTION_TYPE_LABEL: Record<Question['type'], string> = {
  single: '单选',
  multiple: '多选',
  boolean: '判断',
};

interface QuestionResult {
  question: Question;
  picked: number[];
  correct: boolean;
}

interface QuizOutcome {
  score: number;
  passed: boolean;
  details: QuestionResult[];
  saveError: string | null;
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function sameAnswer(picked: number[], answer: number[]): boolean {
  const a = new Set(picked);
  const b = new Set(answer);
  if (a.size !== b.size) return false;
  for (const value of b) {
    if (!a.has(value)) return false;
  }
  return true;
}

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; meta: ModuleConfig; questions: Question[] };

export default function Quiz() {
  const { sid = '', mid = '' } = useParams();
  const store = useMemo(() => getProgressStore(), []);
  const moduleKey = recordKey(sid, mid);

  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [reloadKey, setReloadKey] = useState(0);
  const [lastIds, setLastIds] = useState<string[]>([]);
  const [phase, setPhase] = useState<'intro' | 'active' | 'result'>('intro');
  const [drawn, setDrawn] = useState<Question[]>([]);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number[]>([]);
  const [answers, setAnswers] = useState<number[][]>([]);
  const [outcome, setOutcome] = useState<QuizOutcome | null>(null);
  const [drawNotice, setDrawNotice] = useState<string>('');

  useEffect(() => {
    let alive = true;
    setState({ status: 'loading' });
    Promise.all([
      fetchJson<ModuleConfig>(contentPath(sid, mid, 'meta')),
      fetchJson<unknown>(contentPath(sid, mid, 'questions')),
    ])
      .then(async ([meta, rawQuestions]) => {
        if (!alive) return;
        const questions = filterValidQuestions(rawQuestions);
        const records = await store.listQuizRecords(moduleKey).catch(() => []);
        const last = records.length > 0 ? records[records.length - 1] : undefined;
        if (!alive) return;
        setState({ status: 'ready', meta, questions });
        setLastIds(last?.questionIds ?? []);
        setPhase('intro');
        setOutcome(null);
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

  const drawSize = state.status === 'ready' ? state.meta.quizDrawSize ?? 10 : 10;
  const available = state.status === 'ready'
    ? state.questions.filter((q) => !lastIds.includes(q.id)).length
    : 0;

  const startQuiz = () => {
    if (state.status !== 'ready' || state.questions.length === 0) return;
    const exclusion = new Set(lastIds);
    let pool = state.questions.filter((q) => !exclusion.has(q.id));
    let notice = '';
    if (pool.length === 0) {
      pool = [...state.questions];
      notice = '上一卷已覆盖全题库，本轮回退完整题库重抽。';
    } else if (pool.length < drawSize) {
      notice = `题库不足，本次抽题 ${pool.length} 道。`;
    }
    // 可用题数为 0 时绝不进入 active（空卷会渲染空白）
    if (pool.length === 0) return;
    const picked = shuffle(pool).slice(0, Math.min(drawSize, pool.length));
    setDrawNotice(notice);
    setDrawn(picked);
    setIndex(0);
    setAnswers([]);
    setSelected([]);
    setOutcome(null);
    setPhase('active');
  };

  const finish = (allAnswers: number[][]) => {
    if (state.status !== 'ready') return;
    const meta = state.meta;
    const details: QuestionResult[] = drawn.map((question, i) => {
      const picked = allAnswers[i] ?? [];
      return { question, picked, correct: sameAnswer(picked, question.answer) };
    });
    const correctCount = details.filter((item) => item.correct).length;
    const score = drawn.length === 0 ? 0 : Math.round((correctCount / drawn.length) * 100);
    const passed = score >= meta.passScore;
    setOutcome({ score, passed, details, saveError: null });
    setPhase('result');
    store
      .addQuizRecord({
        module: moduleKey,
        score,
        passScore: meta.passScore,
        passed,
        questionIds: drawn.map((q) => q.id),
      })
      .catch(() => {
        setOutcome((prev) => (prev ? { ...prev, saveError: '成绩未能写入本地存储，刷新后不会保留' } : prev));
      });
  };

  const nextQuestion = () => {
    if (selected.length === 0) return;
    const nextAnswers = [...answers, selected];
    if (index + 1 < drawn.length) {
      setAnswers(nextAnswers);
      setIndex(index + 1);
      setSelected([]);
      return;
    }
    finish(nextAnswers);
  };

  const toggleOption = (optionIndex: number) => {
    const current = drawn[index];
    if (!current) return;
    if (current.type === 'multiple') {
      setSelected((prev) =>
        prev.includes(optionIndex)
          ? prev.filter((value) => value !== optionIndex)
          : [...prev, optionIndex].sort((a, b) => a - b),
      );
      return;
    }
    setSelected([optionIndex]);
  };

  const restart = async () => {
    const records = await store.listQuizRecords(moduleKey).catch(() => []);
    const last = records.length > 0 ? records[records.length - 1] : undefined;
    setLastIds(last?.questionIds ?? []);
    setIndex(0);
    setAnswers([]);
    setSelected([]);
    setOutcome(null);
    setPhase('intro');
  };

  if (state.status === 'loading') {
    return (
      <ModuleChrome subjectId={sid} moduleId={mid} active="quiz">
        <section className="card space-y-2 p-4">
          <p className="text-sm text-slate-500">正在加载测验数据…</p>
        </section>
      </ModuleChrome>
    );
  }

  if (state.status === 'error') {
    return (
      <ModuleChrome subjectId={sid} moduleId={mid} active="quiz">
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

  const { meta } = state;

  return (
    <ModuleChrome subjectId={sid} moduleId={mid} active="quiz">
      <section className="space-y-4">
        <p className="text-sm text-slate-500">
          每卷抽 {drawSize} 题，按百分制计分；达到 {meta.passScore} 分视为通过。
        </p>

      {phase === 'intro' && (
        <div className="space-y-3 rounded border border-slate-200 bg-white p-4">
          {state.questions.length === 0 && (
            <p
              role="alert"
              data-testid="quiz-pool-empty"
              className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800"
            >
              题库为空或全部题目无效，暂无法开始测验；请检查 questions.json 或稍后重试。
            </p>
          )}
          {lastIds.length > 0 && (
            <p className="text-xs text-slate-500">
              已排除上一卷的 {lastIds.length} 道题；本轮可用 {available} 题。
            </p>
          )}
          {available === 0 && state.questions.length > 0 && (
            <p className="text-xs text-amber-600">
              上一卷已覆盖全题库，开始后将回退完整题库重抽。
            </p>
          )}
          {available > 0 && available < drawSize && (
            <p data-testid="quiz-pool-note" className="text-xs text-amber-600">
              题库不足，本次抽题 {available} 道。
            </p>
          )}
          <button
            type="button"
            data-testid="quiz-start"
            disabled={state.questions.length === 0}
            onClick={startQuiz}
            className="rounded bg-blue-600 px-4 py-2 text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            开始测验
          </button>
        </div>
      )}

      {phase === 'active' && drawn[index] && (
        <div className="space-y-4 rounded border border-slate-200 bg-white p-4">
          {drawNotice && (
            <p data-testid="quiz-draw-notice" className="text-xs text-amber-600">
              {drawNotice}
            </p>
          )}
          <p className="text-sm text-slate-500">
            第 {index + 1} / {drawn.length} 题 · {QUESTION_TYPE_LABEL[drawn[index].type]}
          </p>
          <div data-testid="question-id" className="text-xs font-mono text-slate-400">
            {drawn[index].id}
          </div>
          <p className="text-base font-medium">{drawn[index].stem}</p>
          <div className="space-y-2">
            {drawn[index].options.map((option, optionIndex) => {
              const active = selected.includes(optionIndex);
              return (
                <button
                  key={optionIndex}
                  type="button"
                  data-testid={`option-${optionIndex}`}
                  aria-pressed={active}
                  onClick={() => toggleOption(optionIndex)}
                  className={`block w-full rounded border p-3 text-left text-sm ${
                    active
                      ? 'border-blue-500 bg-blue-50 text-blue-900'
                      : 'border-slate-200 hover:border-blue-300'
                  }`}
                >
                  {option}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            data-testid="next-question"
            disabled={selected.length === 0}
            onClick={nextQuestion}
            className="rounded bg-blue-600 px-4 py-2 text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            {index + 1 === drawn.length ? '提交答卷' : '下一题'}
          </button>
        </div>
      )}

      {phase === 'result' && outcome && (
        <div data-testid="quiz-result" className="space-y-4 rounded border border-slate-200 bg-white p-4">
          <h2 className="text-lg font-semibold">测验结果</h2>
          <p className="text-3xl font-bold">得分：{outcome.score} 分</p>
          <p className={outcome.passed ? 'text-base text-green-700' : 'text-base text-red-600'}>
            {outcome.passed ? '通过' : '未通过'}（及格线 {meta.passScore} 分）
          </p>
          {outcome.saveError && (
            <p role="alert" className="text-sm text-amber-700">
              {outcome.saveError}
            </p>
          )}
          <ol className="space-y-3">
            {outcome.details.map((detail) => (
              <li key={detail.question.id} className="rounded border border-slate-100 p-3 text-sm">
                <p className="font-medium">
                  {detail.correct ? '✓' : '✗'} {detail.question.stem}
                </p>
                <p className="text-slate-600">
                  正确答案：{detail.question.answer.map((i) => detail.question.options[i]).join('、')}
                </p>
                <p className="text-slate-500">解析：{detail.question.explanation}</p>
                <p className="text-xs text-slate-400">
                  AI 档位：{TIER_LABEL[detail.question.aiTier]}
                </p>
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap gap-3 text-sm">
            <button
              type="button"
              onClick={restart}
              className="rounded border border-slate-300 px-3 py-1 hover:bg-slate-100"
            >
              再测一次
            </button>
            <Link
              to={`/subject/${sid}/module/${mid}/subjective`}
              className="rounded bg-blue-600 px-3 py-1 text-white hover:bg-blue-700"
            >
              继续主观题
            </Link>
          </div>
        </div>
      )}
      </section>
    </ModuleChrome>
  );
}
