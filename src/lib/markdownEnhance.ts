/**
 * markdownEnhance.ts — 给渲染后的 markdown 结构做视觉增强。
 *
 * 目标：内容里大量「并列概念 / 分层清单 / 对照关系」原本写成整段文字，
 * 读者要逐字读完才能建立结构感。改成表格后，结构可以直接看出来，
 * 认知负担显著下降。
 *
 * 这里只做**结构包装**，不改文本内容：
 *   - `<table>` 包一层 `.table-wrap`，让宽表可横向滚动、不被正文 38em 限宽压扁。
 *
 * 刻意不做的事：不把列表项自动转成流程图。列表项嵌在 ul/ol 里，
 * 替换成块级节点会破坏列表语义与缩进层级，收益不值得这个风险。
 * 流程类内容改为在 markdown 源里直接写表格（见各 lesson yaml）。
 */

type HastNode = {
  type: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
  value?: string;
};

/**
 * 深度优先遍历，允许替换节点。
 *
 * 注意：被替换出来的新节点**不再递归**。否则把 `<table>` 包成
 * `<div><table/></div>` 后，外层 div 的子节点里又有 table，会再次触发替换，
 * 无限套娃直到栈溢出。
 */
function walk(node: HastNode, visit: (n: HastNode) => HastNode | void): HastNode {
  const replaced = visit(node);
  if (replaced) {
    // 替换后只递归原始子节点之外的部分：直接返回，不再深入
    return replaced;
  }
  if (node.children) {
    node.children = node.children.map((child) => walk(child, visit));
  }
  return node;
}

export function enhanceMarkdown() {
  return (tree: HastNode) => {
    walk(tree, (node) => {
      if (node.tagName === 'table') {
        return {
          type: 'element',
          tagName: 'div',
          properties: { className: ['table-wrap'] },
          children: [node],
        } satisfies HastNode;
      }
      return;
    });
  };
}
