import { useMemo, useState } from 'react';
import type { Question } from '../types';
import { NODE_QUIZ_SIZE, pickNodeQuiz, questionsForNode, sameAnswer } from '../lib/quiz';

const QUESTION_TYPE_LABEL: Record<Question['type'], string> = {
  single: '单选',
  multiple: '多选',
  boolean: '判断',
};

interface NodeAttempt {
  picked: number[];
  correct: boolean;
}

/**
 * 学页节点底部的「本节小测」：从当前节点关联题中抽 3 道即时判定。
 * 只做学习辅助，不写入进度存储（不进 quizRecords、不影响模块「练」与里程碑）。
 */
export default function NodeQuiz({ nodeId, questions }: { nodeId: string; questions: Question[] }) {
  const pool = useMemo(() => questionsForNode(questions, nodeId), [questions, nodeId]);
  const [drawn, setDrawn] = useState<Question[]>(() => pickNodeQuiz(pool, NODE_QUIZ_SIZE));
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number[]>([]);
  const [attempts, setAttempts] = useState<Record<string, NodeAttempt>>({});

  if (pool.length === 0 || drawn.length === 0) return null;

  const current = drawn[Math.min(index, drawn.length - 1)];
  const attempt = attempts[current.id];
  const answered = Boolean(attempt);
  const answeredCount = drawn.filter((question) => Boolean(attempts[question.id])).length;
  const finished = answeredCount === drawn.length;
  const correctCount = drawn.filter((question) => attempts[question.id]?.correct).length;

  const commit = (picked: number[]) => {
    if (answered) return;
    const correct = sameAnswer(picked, current.answer);
    setAttempts((prev) => ({ ...prev, [current.id]: { picked, correct } }));
  };

  const chooseOption = (optionIndex: number) => {
    if (answered) return;
    if (current.type === 'multiple') {
      setSelected((prev) =>
        prev.includes(optionIndex)
          ? prev.filter((value) => value !== optionIndex)
          : [...prev, optionIndex].sort((a, b) => a - b),
      );
      return;
    }
    setSelected([optionIndex]);
    commit([optionIndex]);
  };

  const goNext = () => {
    if (!answered || index + 1 >= drawn.length) return;
    setIndex(index + 1);
    setSelected([]);
  };

  const restart = () => {
    setDrawn(pickNodeQuiz(pool, NODE_QUIZ_SIZE, drawn.map((question) => question.id)));
    setIndex(0);
    setSelected([]);
    setAttempts({});
  };

  return (
    <section
      data-testid="node-quiz"
      className="mt-5 space-y-3 rounded-lg border border-slate-200 bg-white px-4 py-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-base font-bold text-slate-900">本节小测</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            从本节点关联题目中抽 {Math.min(NODE_QUIZ_SIZE, pool.length)} 道即时判定；仅作自测，不计入模块「练」的进度。
          </p>
        </div>
        <span data-testid="node-quiz-progress" className="text-xs text-slate-500">
          第 {index + 1} / {drawn.length} 题
        </span>
      </div>

      <div data-testid="node-quiz-question" data-question-id={current.id} className="space-y-3">
        <p className="text-xs text-slate-400">{QUESTION_TYPE_LABEL[current.type]}</p>
        <p className="text-sm font-medium text-slate-900">{current.stem}</p>
        <div className="space-y-2">
          {current.options.map((option, optionIndex) => {
            const active = selected.includes(optionIndex);
            return (
              <button
                key={optionIndex}
                type="button"
                data-testid={`node-quiz-option-${optionIndex}`}
                aria-pressed={active}
                aria-disabled={answered}
                onClick={() => chooseOption(optionIndex)}
                className={`block w-full rounded border p-2.5 text-left text-sm ${
                  active
                    ? 'border-blue-500 bg-blue-50 text-blue-900'
                    : 'border-slate-200 hover:border-blue-300'
                } ${answered ? 'cursor-default' : ''}`}
              >
                {option}
              </button>
            );
          })}
        </div>
        {current.type === 'multiple' && !answered && (
          <button
            type="button"
            data-testid="node-quiz-confirm"
            disabled={selected.length === 0}
            onClick={() => commit(selected)}
            className="rounded bg-blue-600 px-4 py-1.5 text-sm text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            确认
          </button>
        )}
      </div>

      {attempt && (
        <div
          data-testid="node-quiz-feedback"
          className={`space-y-1 rounded-lg border px-3 py-2 text-sm ${
            attempt.correct
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-700'
          }`}
        >
          <p className="font-medium">{attempt.correct ? '✓ 回答正确' : '✗ 回答错误'}</p>
          <p className="text-slate-700">
            正确答案：{current.answer.map((i) => current.options[i]).join('、')}
          </p>
          <p className="text-slate-600">解析：{current.explanation}</p>
        </div>
      )}

      {answered && index + 1 < drawn.length && (
        <button
          type="button"
          data-testid="node-quiz-next"
          onClick={goNext}
          className="rounded bg-blue-600 px-4 py-1.5 text-sm text-white hover:bg-blue-700"
        >
          下一题
        </button>
      )}

      {finished && (
        <div
          data-testid="node-quiz-result"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2"
        >
          <p data-testid="node-quiz-score" className="text-sm font-medium text-slate-800">
            本组得分：{correctCount} / {drawn.length}
          </p>
          <button
            type="button"
            data-testid="node-quiz-restart"
            onClick={restart}
            className="rounded-lg border border-slate-300 px-3 py-1 text-sm text-slate-600 hover:bg-white"
          >
            换一组
          </button>
        </div>
      )}
    </section>
  );
}
