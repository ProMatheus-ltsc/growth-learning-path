import { describe, it, expect, beforeAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import yaml from 'js-yaml';
import { validateLesson } from '../scripts/content-check.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const C1_DIR = path.join(ROOT, 'public/content/growth/communication/c1');
const JSON_NAMES = ['meta', 'nodes', 'questions', 'subjectives', 'tasks', 'glossary'];

function loadC1() {
  const lesson = yaml.load(
    fs.readFileSync(path.join(ROOT, 'content/lessons/communication/c1.yaml'), 'utf8'),
  );
  const curriculum = yaml.load(
    fs.readFileSync(path.join(ROOT, 'content/curriculum.yaml'), 'utf8'),
  );
  const mod = curriculum.subjects
    .flatMap((s) => s.modules.map((m) => ({ ...m, subjectId: s.id })))
    .find((m) => m.id === 'c1');
  return { lesson, mod };
}

beforeAll(() => {
  execFileSync(process.execPath, ['scripts/build-content.mjs'], {
    cwd: ROOT,
    stdio: 'pipe',
  });
}, 60000);

describe('content pipeline: c1 生成物', () => {
  it('build 后 c1 目录恰好有 6 个 JSON 文件', () => {
    expect(fs.existsSync(C1_DIR)).toBe(true);
    for (const name of JSON_NAMES) {
      const p = path.join(C1_DIR, `${name}.json`);
      expect(fs.existsSync(p), `${name}.json 应存在`).toBe(true);
      expect(() => JSON.parse(fs.readFileSync(p, 'utf8'))).not.toThrow();
    }
  });

  it('c1 达到 deep 档位（8 节点 / 48 题 / 6 主观 / 3 任务）', () => {
    const nodes = JSON.parse(fs.readFileSync(path.join(C1_DIR, 'nodes.json'), 'utf8'));
    const questions = JSON.parse(fs.readFileSync(path.join(C1_DIR, 'questions.json'), 'utf8'));
    const subjectives = JSON.parse(fs.readFileSync(path.join(C1_DIR, 'subjectives.json'), 'utf8'));
    const tasks = JSON.parse(fs.readFileSync(path.join(C1_DIR, 'tasks.json'), 'utf8'));
    const glossary = JSON.parse(fs.readFileSync(path.join(C1_DIR, 'glossary.json'), 'utf8'));
    expect(nodes.length).toBeGreaterThanOrEqual(8);
    expect(questions.length).toBeGreaterThanOrEqual(48);
    expect(subjectives.length).toBeGreaterThanOrEqual(6);
    expect(tasks.length).toBeGreaterThanOrEqual(3);
    expect(glossary.length).toBeGreaterThanOrEqual(8);
    expect(questions.filter((q) => q.isEnglish === true).length).toBeGreaterThanOrEqual(2);
  });

  it('c1 通过完整校验（含 sourceRefs 快照存在性）', () => {
    const { lesson, mod } = loadC1();
    const { errors } = validateLesson(lesson, mod, { root: ROOT, checkSources: true });
    expect(errors).toEqual([]);
  });

  it('c1 全部节点带非空 humanGuide（人必须掌握的拓展讲解）并写入生成物', () => {
    const { lesson } = loadC1();
    expect(lesson.nodes.length).toBeGreaterThanOrEqual(8);
    for (const node of lesson.nodes) {
      expect(typeof node.humanGuide, `${node.id} humanGuide 应为字符串`).toBe('string');
      expect(node.humanGuide.trim().length, `${node.id} humanGuide 不应为空`).toBeGreaterThan(20);
    }
    const nodes = JSON.parse(fs.readFileSync(path.join(C1_DIR, 'nodes.json'), 'utf8'));
    for (const node of nodes) {
      expect(typeof node.humanGuide, `${node.id} 生成物应保留 humanGuide`).toBe('string');
      expect(node.humanGuide.trim().length).toBeGreaterThan(20);
    }
  });

  it('c1 每道题带合法 nodeId，每节点至少 3 题并写入生成物', () => {
    const { lesson } = loadC1();
    const nodeIds = new Set(lesson.nodes.map((n) => n.id));
    const countByNode = new Map();
    for (const question of lesson.questions) {
      expect(typeof question.nodeId, `${question.id} 应标注 nodeId`).toBe('string');
      expect(nodeIds.has(question.nodeId), `${question.id} 的 nodeId 应是本模块节点`).toBe(true);
      countByNode.set(question.nodeId, (countByNode.get(question.nodeId) || 0) + 1);
    }
    for (const nodeId of nodeIds) {
      const count = countByNode.get(nodeId) || 0;
      expect(count, `节点 ${nodeId} 至少关联 3 道题`).toBeGreaterThanOrEqual(3);
    }
    const questions = JSON.parse(fs.readFileSync(path.join(C1_DIR, 'questions.json'), 'utf8'));
    expect(questions.length).toBeGreaterThanOrEqual(48);
    expect(questions.every((q) => typeof q.nodeId === 'string')).toBe(true);
  });
});

describe('content pipeline: 反例被拒', () => {
  it('题目答案越界被拒', () => {
    const { lesson, mod } = loadC1();
    const broken = JSON.parse(JSON.stringify(lesson));
    broken.questions[0].answer = [9];
    const { errors } = validateLesson(broken, mod, { root: ROOT, checkSources: false });
    expect(errors.some((e) => e.includes('answer 越界'))).toBe(true);
  });

  it('节点 aiTier 比模块更代劳被拒（collaborate 模块下出现 delegate 节点）', () => {
    const { lesson, mod } = loadC1();
    const broken = JSON.parse(JSON.stringify(lesson));
    broken.nodes[0].aiTier = 'delegate'; // 模块 aiTier = collaborate
    const { errors } = validateLesson(broken, mod, { root: ROOT, checkSources: false });
    expect(mod.aiTier).toBe('collaborate');
    expect(errors.some((e) => e.includes('更代劳'))).toBe(true);
  });

  it('节点 aiTier 比模块更“人肉”是允许的（human 节点）', () => {
    const { lesson, mod } = loadC1();
    const broken = JSON.parse(JSON.stringify(lesson));
    broken.nodes[0].aiTier = 'human';
    const { errors } = validateLesson(broken, mod, { root: ROOT, checkSources: false });
    expect(errors.some((e) => e.includes('更代劳'))).toBe(false);
  });

  it('节点 humanGuide 为空字符串被拒', () => {
    const { lesson, mod } = loadC1();
    const broken = JSON.parse(JSON.stringify(lesson));
    broken.nodes[0].humanGuide = '   ';
    const { errors } = validateLesson(broken, mod, { root: ROOT, checkSources: false });
    expect(errors.some((e) => e.includes('humanGuide'))).toBe(true);
  });

  it('题目 nodeId 不在本模块节点中被拒', () => {
    const { lesson, mod } = loadC1();
    const broken = JSON.parse(JSON.stringify(lesson));
    broken.questions[0].nodeId = 'c1-n99';
    const { errors } = validateLesson(broken, mod, { root: ROOT, checkSources: false });
    expect(errors.some((e) => e.includes('nodeId 不在本模块节点中'))).toBe(true);
  });

  it('节点没有任何关联题目被拒', () => {
    const { lesson, mod } = loadC1();
    const broken = JSON.parse(JSON.stringify(lesson));
    broken.questions = broken.questions.filter((q) => q.nodeId !== 'c1-n1');
    const { errors } = validateLesson(broken, mod, { root: ROOT, checkSources: false });
    expect(errors.some((e) => e.includes('c1-n1') && e.includes('没有关联题目'))).toBe(true);
  });
});

describe('content pipeline: 新增硬门反例', () => {
  it('节点关联题目不足 3 道被拒', () => {
    const { lesson, mod } = loadC1();
    const broken = JSON.parse(JSON.stringify(lesson));
    let kept = 0;
    broken.questions = broken.questions.filter((q) => {
      if (q.nodeId !== 'c1-n1') return true;
      kept += 1;
      return kept <= 2;
    });
    const { errors } = validateLesson(broken, mod, { root: ROOT, checkSources: false });
    expect(errors.some((e) => e.includes('c1-n1') && e.includes('2/3'))).toBe(true);
  });

  it('题目缺少 nodeId 被拒', () => {
    const { lesson, mod } = loadC1();
    const broken = JSON.parse(JSON.stringify(lesson));
    delete broken.questions[0].nodeId;
    const { errors } = validateLesson(broken, mod, { root: ROOT, checkSources: false });
    expect(errors.some((e) => e.includes('缺少 nodeId'))).toBe(true);
  });

  it('humanGuide 缺少小节标记被拒', () => {
    const { lesson, mod } = loadC1();
    const broken = JSON.parse(JSON.stringify(lesson));
    broken.nodes[0].humanGuide = broken.nodes[0].humanGuide.replace('**常见误区**', '**误区**');
    const { errors } = validateLesson(broken, mod, { root: ROOT, checkSources: false });
    expect(
      errors.some((e) => e.includes('c1-n1') && e.includes('humanGuide') && e.includes('常见误区')),
    ).toBe(true);
  });

  it('humanGuide 小节标记之间缺正文被拒', () => {
    const { lesson, mod } = loadC1();
    const broken = JSON.parse(JSON.stringify(lesson));
    broken.nodes[0].humanGuide = [
      '**为什么必须由人掌握**：原因',
      '',
      '**要练到什么程度**：',
      '',
      '**常见误区**：误区',
      '',
      '**自检**：自检',
    ].join('\n');
    const { errors } = validateLesson(broken, mod, { root: ROOT, checkSources: false });
    expect(errors.some((e) => e.includes('humanGuide') && e.includes('缺正文'))).toBe(true);
  });

  it('节点缺少 humanGuide 被拒', () => {
    const { lesson, mod } = loadC1();
    const broken = JSON.parse(JSON.stringify(lesson));
    delete broken.nodes[0].humanGuide;
    const { errors } = validateLesson(broken, mod, { root: ROOT, checkSources: false });
    expect(errors.some((e) => e.includes('humanGuide'))).toBe(true);
  });

  it('节点数组顺序与 seq 不一致被拒', () => {
    const { lesson, mod } = loadC1();
    const broken = JSON.parse(JSON.stringify(lesson));
    const first = broken.nodes[0];
    broken.nodes[0] = broken.nodes[1];
    broken.nodes[1] = first;
    const { errors } = validateLesson(broken, mod, { root: ROOT, checkSources: false });
    expect(errors.some((e) => e.includes('节点顺序与 seq 不一致'))).toBe(true);
  });

  it('节点 seq 不连续或重复被拒', () => {
    const { lesson, mod } = loadC1();
    const broken = JSON.parse(JSON.stringify(lesson));
    broken.nodes[1].seq = 1;
    const { errors } = validateLesson(broken, mod, { root: ROOT, checkSources: false });
    expect(errors.some((e) => e.includes('节点顺序与 seq 不一致'))).toBe(true);
  });

  it('节点缺少 sourceRefs 被拒', () => {
    const { lesson, mod } = loadC1();
    const broken = JSON.parse(JSON.stringify(lesson));
    broken.nodes[0].sourceRefs = [];
    const { errors } = validateLesson(broken, mod, { root: ROOT, checkSources: true });
    expect(errors.some((e) => e.includes('缺 sourceRefs'))).toBe(true);
  });
});
