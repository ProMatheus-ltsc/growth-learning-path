// 题库合法性过滤（F-004 failureModes）：answer 越界或选项不足 2 个的题跳过并 console.warn；
// 其余缺字段/枚举非法的题目同样跳过，避免抽到不可作答的题后空白渲染。
// 校验保持宽松的最小可作答口径，与 schemas/lesson.schema.json 的题目约束一致。
import type { Question } from '../types';

const QUESTION_TYPES = new Set(['single', 'multiple', 'boolean']);
const AI_TIERS = new Set(['delegate', 'collaborate', 'human']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

/** 返回第一条不合法原因；合法返回 null。 */
export function questionIssue(value: unknown): string | null {
  if (!isRecord(value)) return '题目不是对象';
  if (!isNonEmptyString(value.id)) return '缺少 id';
  if (typeof value.type !== 'string' || !QUESTION_TYPES.has(value.type)) {
    return `type 非法（${String(value.type)}）`;
  }
  if (!isNonEmptyString(value.stem)) return '缺少题干';
  if (!Array.isArray(value.options)) return '缺少 options';
  if (value.options.length < 2) return `选项不足 2 个（${value.options.length}）`;
  if (value.options.some((option) => !isNonEmptyString(option))) return '存在空选项';
  if (!Array.isArray(value.answer) || value.answer.length === 0) return '缺少 answer';
  const unique = new Set<number>();
  for (const index of value.answer) {
    if (typeof index !== 'number' || !Number.isInteger(index)) return 'answer 含非整数下标';
    if (index < 0 || index >= value.options.length) return `answer 下标越界（${index}）`;
    if (unique.has(index)) return `answer 下标重复（${index}）`;
    unique.add(index);
  }
  if (value.type !== 'multiple' && value.answer.length !== 1) {
    return `${value.type} 题答案必须为 1 个下标`;
  }
  if (typeof value.explanation !== 'string') return '缺少 explanation';
  if (typeof value.aiTier !== 'string' || !AI_TIERS.has(value.aiTier)) {
    return `aiTier 非法（${String(value.aiTier)}）`;
  }
  if (value.difficulty !== 1 && value.difficulty !== 2 && value.difficulty !== 3) {
    return `difficulty 非法（${String(value.difficulty)}）`;
  }
  if (value.nodeId !== undefined) {
    if (!isNonEmptyString(value.nodeId)) return 'nodeId 必须为非空字符串';
    if (!/^[a-z][0-9]{1,2}-n[0-9]{1,2}$/.test(value.nodeId)) {
      return `nodeId 格式非法（${value.nodeId}）`;
    }
  }
  return null;
}

export function isValidQuestion(value: unknown): value is Question {
  return questionIssue(value) === null;
}

/**
 * 过滤题库：逐题 console.warn（带题 id 与原因），返回可作答题目。
 * 传入非数组（文件格式损坏）时按空题库处理并 console.warn。
 */
export function filterValidQuestions(items: unknown): Question[] {
  if (!Array.isArray(items)) {
    console.warn('[quiz] 题目文件不是数组，按空题库处理');
    return [];
  }
  const valid: Question[] = [];
  items.forEach((item, index) => {
    const issue = questionIssue(item);
    if (issue === null) {
      valid.push(item as Question);
      return;
    }
    const id =
      isRecord(item) && typeof item.id === 'string' && item.id.length > 0 ? item.id : `#${index}`;
    console.warn(`[quiz] 跳过无效题目 ${id}：${issue}`);
  });
  return valid;
}

/** 节点小测每轮抽题数（题目不足时全出）。 */
export const NODE_QUIZ_SIZE = 3;

/** 集合相等判定：与顺序无关，多选全对才为 true。 */
export function sameAnswer(picked: number[], answer: number[]): boolean {
  const a = new Set(picked);
  const b = new Set(answer);
  if (a.size !== b.size) return false;
  for (const value of b) {
    if (!a.has(value)) return false;
  }
  return true;
}

/** 取当前节点的关联题目（按 nodeId 精确匹配）。 */
export function questionsForNode(questions: Question[], nodeId: string): Question[] {
  return questions.filter((question) => question.nodeId === nodeId);
}

function shuffleWith<T>(items: T[], random: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * 节点小测抽题：优先从排除当前组后的剩余题里抽 count 道；
 * 剩余不足 count 时回退完整题库（保证组内题数稳定），题库本身不足则全出。
 */
export function pickNodeQuiz(
  pool: Question[],
  count = NODE_QUIZ_SIZE,
  excludeIds: string[] = [],
  random: () => number = Math.random,
): Question[] {
  if (pool.length === 0 || count <= 0) return [];
  const size = Math.min(count, pool.length);
  const excluded = new Set(excludeIds);
  const fresh = pool.filter((question) => !excluded.has(question.id));
  const base = fresh.length >= size ? fresh : pool;
  return shuffleWith(base, random).slice(0, size);
}
