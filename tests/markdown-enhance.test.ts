import { describe, expect, it } from 'vitest';
import { enhanceMarkdown } from '../src/lib/markdownEnhance';

type HastNode = {
  type: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
  value?: string;
};

/** 构造一棵最小的 hast 树：<div><table><tbody><tr><td>x</td></tr></tbody></table></div> */
function makeTree(): HastNode {
  const text = (v: string): HastNode => ({ type: 'text', value: v });
  const td: HastNode = { type: 'element', tagName: 'td', children: [text('x')] };
  const tr: HastNode = { type: 'element', tagName: 'tr', children: [td] };
  const tbody: HastNode = { type: 'element', tagName: 'tbody', children: [tr] };
  const table: HastNode = { type: 'element', tagName: 'table', children: [tbody] };
  return { type: 'element', tagName: 'div', children: [table] };
}

function run(tree: HastNode): HastNode {
  const plugin = enhanceMarkdown();
  plugin(tree);
  return tree;
}

function find(node: HastNode, tag: string, acc: HastNode[] = []): HastNode[] {
  if (node.tagName === tag) acc.push(node);
  for (const c of node.children ?? []) find(c, tag, acc);
  return acc;
}

describe('enhanceMarkdown', () => {
  it('给 table 包一层 table-wrap 容器', () => {
    const tree = run(makeTree());
    const wraps = find(tree, 'div').filter((d) =>
      (d.properties?.className as string[] | undefined)?.includes('table-wrap'),
    );
    expect(wraps.length).toBe(1);
    // 被包裹的正是原 table
    expect(find(wraps[0], 'table').length).toBe(1);
  });

  it('不产生无限递归（回归：曾经 RangeError: Maximum call stack size exceeded）', () => {
    // 替换后若继续递归子节点，会不断套 div 直到栈溢出。
    // 这里跑一次并确认 table 数量不爆炸。
    const tree = run(makeTree());
    expect(find(tree, 'table').length).toBe(1);
    const wraps = find(tree, 'div').filter((d) =>
      (d.properties?.className as string[] | undefined)?.includes('table-wrap'),
    );
    expect(wraps.length).toBe(1);
  });

  it('多层嵌套结构里的每个 table 都被包裹', () => {
    const t1 = makeTree();
    const t2 = makeTree();
    const root: HastNode = {
      type: 'element',
      tagName: 'div',
      children: [t1, t2],
    };
    const out = run(root);
    const wraps = find(out, 'div').filter((d) =>
      (d.properties?.className as string[] | undefined)?.includes('table-wrap'),
    );
    expect(wraps.length).toBe(2);
    expect(find(out, 'table').length).toBe(2);
  });

  it('没有表格时结构不变', () => {
    const root: HastNode = {
      type: 'element',
      tagName: 'div',
      children: [
        { type: 'element', tagName: 'p', children: [{ type: 'text', value: 'hello' }] },
      ],
    };
    const out = run(root);
    expect(find(out, 'table').length).toBe(0);
    expect(out.children?.length).toBe(1);
    expect(out.children?.[0].tagName).toBe('p');
  });
});
