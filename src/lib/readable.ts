/**
 * readable.ts — 把「一条 bullet 塞进多个概念」的密集列表项，机械展开成
 * 「父项 + 子项」的层级结构。
 *
 * 背景：课程内容里大量出现这种写法——
 *
 *   - 维度3 与 AI 协同的三种模式：AI 作为助手（我主导、AI 辅助；适用创意工作…）；
 *     AI 作为教练（AI 主导、我执行；适用技能学习…）。关键原则：明确分工、保持批判。
 *
 * 单条 400–680 字，在 38 字/行的正文宽度下要占十几行，眼睛没有落点，
 * 这是「读起来累」的主因。作者用「；」「——」「（…）」表达层级，但这些符号
 * 在 markdown 渲染后几乎不可见，结构信息全部丢失。
 *
 * 本模块把**标点还原成层级**：
 *   1. `；`   → 并列项，各自成子项
 *   2. `——`  → 「主题——展开」，展开部分降为子项
 *   3. `（…）` → 「要点（说明）」，说明部分降为子项
 *
 * 设计约束：
 *   1. 纯文本变换，不新增/删除语义内容——只把标点换成结构；
 *   2. 只处理「足够长且确实含结构标点」的列表项，短句一律原样保留；
 *   3. 幂等：展开后的子项通常已足够短，再跑一次不产生变化；
 *   4. 保留缩进层级与列表标记类型。
 */

/**
 * 触发展开的最短字符数。
 *
 * 参考：正文 38 字/行，超过约 3 行（≈110 字）的列表项在视觉上已经成块，
 * 眼睛需要回行找落点。取 100 作为阈值，略低于 3 行，宁可多拆一点也不留大块。
 */
const DENSE_MIN_LEN = 100;

/** 至少要有这么多段才值得按「；」展开（1 段说明没有分隔）。 */
const SPLIT_MIN_PARTS = 2;

/** 引导词加粗的最大长度。超过说明冒号前是完整句子，不该当小标题。 */
const LEAD_MAX_LEN = 28;

/** 递归展开的最大深度，避免把一句话拆成七八层。 */
const MAX_DEPTH = 3;

const LIST_ITEM = /^(\s*)([-*+])\s+(.*)$/;

/** 给「引导词：正文」的引导词加粗；已有粗体或引导词过长则原样返回。 */
function boldLead(text: string): string {
  if (text.includes('**')) return text;
  const idx = text.indexOf('：');
  if (idx <= 0 || idx > LEAD_MAX_LEN) return text;
  const lead = text.slice(0, idx);
  // 引导词里出现句末标点，说明它不是标题而是句子的一部分
  if (/[。！？，、；]/.test(lead)) return text;
  return `**${lead}**${text.slice(idx)}`;
}

/**
 * 按顶层分隔符切分：括号内的分隔符不算。
 * 中英文括号都要跟踪，避免把「（甲；乙）」拆坏。
 */
function splitTopLevel(text: string, seps: string[]): string[] {
  const out: string[] = [];
  let depth = 0;
  let buf = '';
  for (const ch of text) {
    if (ch === '（' || ch === '(' || ch === '【' || ch === '《') depth += 1;
    else if (ch === '）' || ch === ')' || ch === '】' || ch === '》') depth = Math.max(0, depth - 1);

    if (depth === 0 && seps.includes(ch)) {
      out.push(buf);
      buf = '';
      continue;
    }
    buf += ch;
  }
  out.push(buf);
  return out.map((s) => s.trim()).filter((s) => s.length > 0);
}

/**
 * 把「要点（说明）」拆成要点与说明。
 *
 * 只在括号位于**末尾**时拆。括号在中间（如「甲（说明）、乙（说明）」）不拆——
 * 那种情况说明整段是并列结构，应由上层的「、」或「；」处理。
 */
function splitTrailingParen(text: string): { lead: string; detail: string } | null {
  // 必须是「前面有内容 + 一个配平的括号组 + 可选句末标点」且括号组在结尾
  const m = /^(.+?)（([^（）]*(?:（[^（）]*）[^（）]*)*)）([。！？]?)$/.exec(text);
  if (!m) return null;
  const [, lead, detail, tail] = m;
  // 要点过长说明括号前是一整句，拆开会断句
  if (lead.length > 40 || detail.length < 20) return null;
  return { lead: lead.trim() + (tail || ''), detail: detail.trim() };
}

/** 把「主题——展开」拆成主题与展开。 */
function splitDash(text: string): { lead: string; detail: string } | null {
  const idx = text.indexOf('——');
  if (idx <= 0) return null;
  const lead = text.slice(0, idx).trim();
  const detail = text.slice(idx + 2).trim();
  if (!lead || detail.length < 20) return null;
  // 主题过长时拆开会让小标题失去概括性
  if (lead.length > 40) return null;
  return { lead, detail };
}

type Node = { text: string; children: Node[] };

/**
 * 识别「甲（说明）、乙（说明）、丙（说明）」这种并列结构。
 *
 * 这是内容里最常见的密集写法之一：多个概念各自带一段括号解释，用顿号串联。
 * 判定条件严格，避免误拆普通顿号枚举（如「成本、质量、进度」）：
 *   1. 至少有 2 段；
 *   2. **过半**的段以「（…）」结尾——只有零星带括号说明时说明不是并列结构；
 *   3. 每段都不太长（≤60 字），否则说明是长句而非并列要点。
 */
function splitParallelParens(text: string): string[] | null {
  // 含「——」时不在此处拆：破折号后的内容往往是一句总结，内部还可能带顿号，
  // 强行按顿号切会把总结语打散（见维度2「——分别对应…」的教训）。
  if (text.includes('——')) return null;

  const parts = splitTopLevel(text, ['、']);
  if (parts.length < 2) return null;

  const withParen = parts.filter((p) => /（[^（）]*）[。！？]?$/.test(p));
  if (withParen.length < 2 || withParen.length * 2 < parts.length) return null;

  // 有段过长时不做并列拆分——那多半是长句里的顿号
  if (parts.some((p) => p.length > 60)) return null;

  return parts;
}

/** 递归地把一段文字解析成节点树。 */
function parseSegment(text: string, depth: number): Node {
  const node: Node = { text, children: [] };
  if (depth >= MAX_DEPTH || text.length < 40) return node;

  // 1. 「主题——展开」
  const dash = splitDash(text);
  if (dash) {
    node.text = dash.lead;
    // 展开部分可能是「甲（说明）、乙（说明）」的并列结构
    const inner = splitParallelParens(dash.detail);
    if (inner) {
      for (const seg of inner) node.children.push(parseSegment(seg, depth + 1));
    } else {
      node.children.push(parseSegment(dash.detail, depth + 1));
    }
    return node;
  }

  // 2. 「要点（说明）」
  const paren = splitTrailingParen(text);
  if (paren) {
    node.text = paren.lead;
    node.children.push(parseSegment(paren.detail, depth + 1));
    return node;
  }

  // 3. 「引导词：甲（说明）、乙（说明）、丙（说明）」
  //    冒号后是一串并列的「概念（解释）」，此时冒号前是分类名，后面各项平级。
  const colonIdx = text.indexOf('：');
  if (colonIdx > 0 && colonIdx <= LEAD_MAX_LEN) {
    const head = text.slice(0, colonIdx);
    const rest = text.slice(colonIdx + 1);
    const parallel = splitParallelParens(rest);
    if (parallel) {
      node.text = `${head}：`;
      for (const seg of parallel) node.children.push(parseSegment(seg, depth + 1));
      return node;
    }
  }

  return node;
}

/** 把节点树渲染成 markdown 行。 */
function renderNode(node: Node, indent: string, marker: string): string[] {
  const lines = [`${indent}${marker} ${boldLead(node.text)}`];
  const childIndent = `${indent}  `;
  for (const child of node.children) {
    lines.push(...renderNode(child, childIndent, '-'));
  }
  return lines;
}

/**
 * 展开单行。返回展开后的多行数组；不满足条件时返回 null 表示原样保留。
 *
 * 分三层处理，顺序很重要：
 *   1. 先按「；」切并列项（括号内的不切）
 *   2. 每段再按「——」/ 末尾括号降级
 *   3. 首段用原列表标记，其余段降为子项
 */
function expandLine(line: string): string[] | null {
  const m = LIST_ITEM.exec(line);
  if (!m) return null;

  const [, indent, marker, body] = m;
  if (body.length < DENSE_MIN_LEN) return null;

  const segments = splitTopLevel(body, ['；']);
  const useSegments = segments.length >= SPLIT_MIN_PARTS ? segments : [body];

  const out: string[] = [];
  useSegments.forEach((seg, i) => {
    const parsed = parseSegment(seg, 0);
    // 首段保留原标记与缩进；其余段降一级
    const segIndent = i === 0 ? indent : `${indent}  `;
    const segMarker = i === 0 ? marker : '-';
    out.push(...renderNode(parsed, segIndent, segMarker));
  });

  // 没有产生任何层级变化时视为未展开
  if (out.length <= 1) return null;
  return out;
}

/**
 * 把 markdown 里的密集列表项展开成层级结构。
 * 非列表行、短列表项一律原样返回。
 */
export function expandDenseLists(md: string): string {
  if (!md) return md;
  const lines = md.split('\n');
  const out: string[] = [];
  for (const line of lines) {
    const expanded = expandLine(line);
    if (expanded) out.push(...expanded);
    else out.push(line);
  }
  return out.join('\n');
}

/** 供测试与自检使用：判定某行是否会被展开。 */
export function wouldExpand(line: string): boolean {
  return expandLine(line) !== null;
}

export const READABLE_LIMITS = {
  DENSE_MIN_LEN,
  SPLIT_MIN_PARTS,
  LEAD_MAX_LEN,
  MAX_DEPTH,
} as const;
