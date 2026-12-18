import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  NODE_QUIZ_SIZE,
  filterValidQuestions,
  isValidQuestion,
  pickNodeQuiz,
  questionIssue,
  questionsForNode,
  sameAnswer,
} from '../src/lib/quiz';
import type { Question } from '../src/types';

const validQuestion = (overrides: Record<string, unknown> = {}) => ({
  id: 'c1-q1',
  type: 'single',
  difficulty: 1,
  stem: '题干',
  options: ['选项一', '选项二'],
  answer: [0],
  explanation: '解析',
  aiTier: 'collaborate',
  ...overrides,
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('quiz: 题目合法性', () => {
  it('合法题目通过', () => {
    expect(questionIssue(validQuestion())).toBeNull();
    expect(isValidQuestion(validQuestion())).toBe(true);
  });

  it('选项少于 2 个被拒', () => {
    expect(questionIssue(validQuestion({ options: ['唯一选项'] }))).toContain('选项不足 2 个');
  });

  it('answer 越界/非整数/重复被拒', () => {
    expect(questionIssue(validQuestion({ answer: [9] }))).toContain('answer 下标越界');
    expect(questionIssue(validQuestion({ answer: [0.5] }))).toContain('answer 含非整数下标');
    expect(questionIssue(validQuestion({ type: 'multiple', answer: [0, 0] }))).toContain(
      'answer 下标重复',
    );
  });

  it('单选/判断题答案必须为 1 个下标', () => {
    expect(questionIssue(validQuestion({ answer: [0, 1] }))).toContain('答案必须为 1 个下标');
    expect(
      questionIssue(validQuestion({ type: 'boolean', options: ['对', '错'], answer: [0] })),
    ).toBeNull();
  });

  it('缺字段/枚举非法被拒', () => {
    expect(questionIssue(null)).toBe('题目不是对象');
    expect(questionIssue(validQuestion({ id: '' }))).toContain('缺少 id');
    expect(questionIssue(validQuestion({ type: 'essay' }))).toContain('type 非法');
    expect(questionIssue(validQuestion({ stem: '' }))).toContain('缺少题干');
    expect(questionIssue(validQuestion({ answer: [] }))).toContain('缺少 answer');
    expect(questionIssue(validQuestion({ aiTier: 'auto' }))).toContain('aiTier 非法');
    expect(questionIssue(validQuestion({ difficulty: 4 }))).toContain('difficulty 非法');
  });

  it('nodeId 可选但若提供必须为合法节点格式', () => {
    expect(questionIssue(validQuestion())).toBeNull();
    expect(questionIssue(validQuestion({ nodeId: 'c1-n1' }))).toBeNull();
    expect(questionIssue(validQuestion({ nodeId: 'c1-n12' }))).toBeNull();
    expect(questionIssue(validQuestion({ nodeId: '' }))).toContain('nodeId 必须为非空字符串');
    expect(questionIssue(validQuestion({ nodeId: 'n1' }))).toContain('nodeId 格式非法');
    expect(questionIssue(validQuestion({ nodeId: 'c1-q1' }))).toContain('nodeId 格式非法');
  });
});

describe('quiz: 节点小测抽题', () => {
  const makeQuestion = (id: string, nodeId = 'c1-n1'): Question => {
    const list = filterValidQuestions([validQuestion({ id, nodeId })]);
    return list[0];
  };

  it('sameAnswer 与选项顺序无关，多选必须全对', () => {
    expect(sameAnswer([1, 0], [0, 1])).toBe(true);
    expect(sameAnswer([0], [0, 1])).toBe(false);
    expect(sameAnswer([1], [0])).toBe(false);
    expect(sameAnswer([], [0])).toBe(false);
  });

  it('questionsForNode 只返回该节点关联题', () => {
    const questions = [
      makeQuestion('c1-q1', 'c1-n1'),
      makeQuestion('c1-q2', 'c1-n2'),
      makeQuestion('c1-q3', 'c1-n1'),
    ];
    expect(questionsForNode(questions, 'c1-n1').map((q) => q.id)).toEqual(['c1-q1', 'c1-q3']);
    expect(questionsForNode(questions, 'c1-n9')).toEqual([]);
  });

  it('题库不足 3 道时全部抽出，空题库返回空', () => {
    const pool = [makeQuestion('c1-q1'), makeQuestion('c1-q2')];
    expect(pickNodeQuiz(pool, NODE_QUIZ_SIZE, [], () => 0)).toHaveLength(2);
    expect(pickNodeQuiz([], NODE_QUIZ_SIZE)).toEqual([]);
  });

  it('默认抽 3 道且不重复', () => {
    const pool = ['q1', 'q2', 'q3', 'q4', 'q5', 'q6'].map((id) => makeQuestion(`c1-${id}`));
    const drawn = pickNodeQuiz(pool, NODE_QUIZ_SIZE);
    expect(drawn).toHaveLength(3);
    expect(new Set(drawn.map((q) => q.id)).size).toBe(3);
  });

  it('换一组优先排除当前组，补足不了时回退完整题库', () => {
    const pool = ['q1', 'q2', 'q3', 'q4', 'q5', 'q6'].map((id) => makeQuestion(`c1-${id}`));
    const first = pickNodeQuiz(pool, 3, [], () => 0);
    const firstIds = first.map((q) => q.id);
    const second = pickNodeQuiz(pool, 3, firstIds, () => 0);
    expect(new Set(second.map((q) => q.id))).toEqual(
      new Set(pool.map((q) => q.id).filter((id) => !firstIds.includes(id))),
    );

    const small = pool.slice(0, 5);
    const picked = pickNodeQuiz(small, 3, firstIds, () => 0);
    expect(picked).toHaveLength(3);
    expect(picked.every((q) => small.some((item) => item.id === q.id))).toBe(true);
  });
});

describe('quiz: 题库过滤', () => {
  it('逐题 console.warn 并只保留合法题目', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const valid = validQuestion();
    const filtered = filterValidQuestions([
      valid,
      validQuestion({ id: 'bad-range', answer: [5] }),
      validQuestion({ id: 'bad-options', options: ['only'] }),
    ]);
    expect(filtered).toEqual([valid]);
    expect(warn).toHaveBeenCalledTimes(2);
    expect(warn.mock.calls[0][0]).toContain('跳过无效题目 bad-range');
    expect(warn.mock.calls[1][0]).toContain('跳过无效题目 bad-options');
  });

  it('非数组输入按空题库处理并告警', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(filterValidQuestions({})).toEqual([]);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toContain('不是数组');
  });
});
