// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import NodeQuiz from '../src/components/NodeQuiz';
import { filterValidQuestions } from '../src/lib/quiz';
import type { Question } from '../src/types';

const rawQuestion = (overrides: Record<string, unknown>) => ({
  id: 'c1-q1',
  type: 'single',
  difficulty: 1,
  stem: '题干',
  options: ['选项一', '选项二'],
  answer: [0],
  explanation: '解析内容',
  aiTier: 'collaborate',
  nodeId: 'c1-n1',
  ...overrides,
});

function buildQuestions(): Question[] {
  return filterValidQuestions([
    rawQuestion({ id: 'c1-q1', stem: '单选一', options: ['甲', '乙'], answer: [0], explanation: '单选解析一' }),
    rawQuestion({
      id: 'c1-q2',
      type: 'multiple',
      stem: '多选一',
      options: ['A', 'B', 'C'],
      answer: [0, 2],
      explanation: '多选解析一',
    }),
    rawQuestion({
      id: 'c1-q3',
      type: 'boolean',
      stem: '判断一',
      options: ['正确', '错误'],
      answer: [1],
      explanation: '判断解析一',
    }),
    rawQuestion({ id: 'c1-q4', stem: '单选二', options: ['甲', '乙'], answer: [1], explanation: '单选解析二' }),
    rawQuestion({
      id: 'c1-q5',
      type: 'multiple',
      stem: '多选二',
      options: ['A', 'B', 'C'],
      answer: [1],
      explanation: '多选解析二',
    }),
    rawQuestion({ id: 'c1-q6', stem: '单选三', options: ['甲', '乙'], answer: [0], explanation: '单选解析三' }),
    rawQuestion({
      id: 'c1-q7',
      nodeId: 'c1-n2',
      stem: '节点二题',
      options: ['甲', '乙'],
      answer: [0],
      explanation: '节点二解析',
    }),
  ]);
}

beforeEach(() => {
  vi.spyOn(Math, 'random').mockReturnValue(0);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('NodeQuiz: 学页本节小测', () => {
  it('当前节点无关联题时整块不渲染', () => {
    const { container } = render(<NodeQuiz nodeId="c1-n9" questions={buildQuestions()} />);
    expect(container.firstChild).toBeNull();
    expect(screen.queryByTestId('node-quiz')).toBeNull();
  });

  it('单选/判断点选即判定，多选需确认，答完显示得分并可换一组', () => {
    const questions = buildQuestions();
    const byId = new Map(questions.map((question) => [question.id, question]));
    render(<NodeQuiz nodeId="c1-n1" questions={questions} />);

    expect(screen.getByTestId('node-quiz')).toBeTruthy();
    expect(screen.getByTestId('node-quiz-progress').textContent).toContain('第 1 / 3 题');

    const seen: string[] = [];
    for (let i = 0; i < 3; i += 1) {
      const questionEl = screen.getByTestId('node-quiz-question');
      const qid = questionEl.getAttribute('data-question-id') ?? '';
      const question = byId.get(qid);
      expect(question, `题目 ${qid} 应来自题库`).toBeTruthy();
      expect(question?.nodeId).toBe('c1-n1');
      seen.push(qid);

      for (const optionIndex of question?.answer ?? []) {
        fireEvent.click(screen.getByTestId(`node-quiz-option-${optionIndex}`));
      }
      if (question?.type === 'multiple') {
        expect(screen.queryByTestId('node-quiz-feedback')).toBeNull();
        fireEvent.click(screen.getByTestId('node-quiz-confirm'));
      }

      const feedback = screen.getByTestId('node-quiz-feedback');
      expect(feedback.textContent).toContain('回答正确');
      expect(feedback.textContent).toContain('正确答案：');
      expect(feedback.textContent).toContain('解析：');
      if (i < 2) {
        fireEvent.click(screen.getByTestId('node-quiz-next'));
      }
    }

    expect(new Set(seen).size).toBe(3);
    expect(screen.getByTestId('node-quiz-score').textContent).toContain('3 / 3');

    fireEvent.click(screen.getByTestId('node-quiz-restart'));
    expect(screen.getByTestId('node-quiz-progress').textContent).toContain('第 1 / 3 题');
    expect(screen.queryByTestId('node-quiz-feedback')).toBeNull();
    const nextId = screen.getByTestId('node-quiz-question').getAttribute('data-question-id') ?? '';
    expect(seen).not.toContain(nextId);
  });

  it('多选勾选后不立即判定，需点确认；答错显示正确答案与解析', () => {
    const questions = buildQuestions().filter((question) => question.id === 'c1-q2');
    render(<NodeQuiz nodeId="c1-n1" questions={questions} />);

    expect(screen.getByTestId('node-quiz-progress').textContent).toContain('第 1 / 1 题');
    const confirm = screen.getByTestId('node-quiz-confirm') as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);

    fireEvent.click(screen.getByTestId('node-quiz-option-0'));
    expect(screen.queryByTestId('node-quiz-feedback')).toBeNull();
    expect(confirm.disabled).toBe(false);

    fireEvent.click(confirm);
    const feedback = screen.getByTestId('node-quiz-feedback');
    expect(feedback.textContent).toContain('回答错误');
    expect(feedback.textContent).toContain('正确答案：A、C');
    expect(feedback.textContent).toContain('多选解析一');
    expect(screen.getByTestId('node-quiz-score').textContent).toContain('0 / 1');
  });

  it('题目不足 3 道时全出', () => {
    const questions = buildQuestions().filter((question) => question.nodeId === 'c1-n1').slice(0, 2);
    render(<NodeQuiz nodeId="c1-n1" questions={questions} />);
    expect(screen.getByTestId('node-quiz-progress').textContent).toContain('第 1 / 2 题');
  });
});
