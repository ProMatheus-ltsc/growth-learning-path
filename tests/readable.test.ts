import { describe, expect, it } from 'vitest';
import { expandDenseLists, wouldExpand, READABLE_LIMITS } from '../src/lib/readable';

describe('expandDenseLists', () => {
  it('把长列表项按分号展开成父子层级', () => {
    const dense =
      '- 维度3 与 AI 协同的三种模式：AI 作为助手（我主导、AI 辅助；适用创意工作与决策制定，方法是我提出框架、AI 填充细节）；AI 作为教练（AI 主导、我执行；适用技能学习与代码编写）；AI 作为伙伴（共同探索；适用研究探索与问题解决）。关键原则：明确分工、保持批判、持续迭代。';
    const out = expandDenseLists(dense);
    const lines = out.split('\n');

    // 父项保留引导词并加粗，括号内的说明被降为子项
    expect(lines[0]).toBe('- **维度3 与 AI 协同的三种模式**：AI 作为助手');
    // 产生多层子项
    expect(lines.length).toBeGreaterThanOrEqual(4);
    expect(lines[1].startsWith('  - ')).toBe(true);
    // 各并列模式都还在
    expect(out).toContain('AI 作为教练');
    expect(out).toContain('AI 作为伙伴');
    // 括号里的说明作为子项保留
    expect(out).toContain('我主导、AI 辅助');
  });

  it('按「——」把主题与展开拆开', () => {
    const dense =
      '- 识别 AI 输出中的错误和幻觉——验证事实（AI 引用数据、事件或人物时快速做事实检查）、识别表述的模糊性（是否用可能、大约掩盖不确定性）、要求具体性（建议太笼统时要求给出可测试的建议），这三步做完才决定是否采纳输出。';
    const out = expandDenseLists(dense);
    const lines = out.split('\n');
    expect(lines[0]).toBe('- 识别 AI 输出中的错误和幻觉');
    expect(lines.length).toBeGreaterThan(1);
    expect(out).toContain('验证事实');
  });

  it('括号内的分号不参与顶层切分', () => {
    const dense =
      '- 某要点：甲（这里有个分号；不应该被切开，因为它还在括号里，而且这段说明本身也足够长以触发后续逻辑）；乙（另一段说明文字也写得足够长，用来确保整行超过阈值）；丙（第三段说明文字同样写得足够长，保证展开逻辑生效）。';
    const out = expandDenseLists(dense);
    // 括号内那一段应保持完整，不被拆成两个子项
    expect(out).toContain('这里有个分号；不应该被切开');
    const lines = out.split('\n');
    // 首段被加粗为引导词，其余并列项降为子项
    expect(lines[0]).toBe('- **某要点**：甲');
    expect(lines.filter((l) => l.trim().startsWith('- ')).length).toBeGreaterThanOrEqual(3);
  });

  it('短列表项原样保留', () => {
    const short = '- 重复性任务 → 交给自动化处理';
    expect(expandDenseLists(short)).toBe(short);
    expect(wouldExpand(short)).toBe(false);
  });

  it('无分号的长列表项不展开', () => {
    const longNoSemi = `- ${'这是一段很长的文字但没有使用分号分隔所以无法判断层级结构'.repeat(4)}`;
    expect(expandDenseLists(longNoSemi)).toBe(longNoSemi);
  });

  it('非列表行（段落、标题）原样保留', () => {
    const md = '**为什么必须由人掌握**：你的专业里哪些是真正的深度，只有本人能诚实判断；AI 能分类但不能替你决定方向，也承担不了责任。';
    expect(expandDenseLists(md)).toBe(md);
  });

  it('已有粗体的引导词不重复加粗', () => {
    const dense = `- **已有标题**：${'甲；'.repeat(80)}`;
    const out = expandDenseLists(dense);
    expect(out.startsWith('- **已有标题**：')).toBe(true);
    expect(out).not.toContain('****');
  });

  it('幂等：展开后再展开不产生变化', () => {
    const dense =
      '- 学习路径四步：能力审计（1–2 天，用审计表评估现状、识别高墙区与可迁移能力缺口）；制定路线图（3–5 天，聚焦 2–3 个关键能力）；开始实践（每月选一个能力维度重点提升）；深入专项能力（通过子文档）。';
    const once = expandDenseLists(dense);
    const twice = expandDenseLists(once);
    expect(twice).toBe(once);
  });

  it('保留缩进层级', () => {
    const dense = `  - 缩进项：${'甲；'.repeat(80)}`;
    const out = expandDenseLists(dense);
    expect(out.split('\n')[0].startsWith('  - ')).toBe(true);
    expect(out.split('\n')[1].startsWith('    - ')).toBe(true);
  });

  it('保留有序列表标记', () => {
    const dense = `1. 第一步：${'甲；'.repeat(80)}`;
    const out = expandDenseLists(dense);
    // 有序列表不在展开范围内（避免改变编号语义）
    expect(out).toBe(dense);
  });

  it('空输入安全', () => {
    expect(expandDenseLists('')).toBe('');
  });

  it('不丢失任何文本内容', () => {
    const dense =
      '- 维度1 保留专业深度：复杂情境判断；跨领域创新；人际信任建立；价值观决策。';
    const out = expandDenseLists(dense);
    // 去掉 markdown 标记与分号后，字符集合应保持一致
    const norm = (s: string) => s.replace(/[*\-\s；]/g, '');
    expect(norm(out)).toBe(norm(dense));
  });

  it('含「——」的并列串不按顿号拆，避免把总结语打散', () => {
    const dense =
      '- 维度2 升级可迁移能力：批判性思维（质疑假设、识别偏见）、复杂问题解决（定义问题、整合资源）、沟通与影响（说服他人、建立共识）、领导力（激励团队、推动变革）、学习能力（快速掌握新领域）——分别对应思维与认知升级、沟通与影响力、领导力发展、元认知与学习方法论模块。';
    const out = expandDenseLists(dense);
    // 整段原样保留：破折号后的总结语内部含顿号，拆开会断句
    expect(out).toBe(dense);
    // 关键：不能出现「元认知与学习方法论模块」这种孤立的残句
    expect(out.split('\n').filter((l) => l.trim().startsWith('- ')).length).toBe(1);
  });

  it('常量导出完整', () => {
    expect(READABLE_LIMITS.DENSE_MIN_LEN).toBeGreaterThan(0);
    expect(READABLE_LIMITS.SPLIT_MIN_PARTS).toBeGreaterThan(1);
    expect(READABLE_LIMITS.LEAD_MAX_LEN).toBeGreaterThan(0);
  });
});
