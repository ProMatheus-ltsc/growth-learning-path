import { afterEach, describe, expect, it } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  buildPack,
  collectLessonIds,
  loadCurriculum,
  reconcileLessons,
} from '../scripts/build-content.mjs';

const REPO_ROOT = fileURLToPath(new URL('..', import.meta.url));
const createdRoots = [];

function makeRoot(moduleIds) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'glp-build-'));
  createdRoots.push(root);
  const curriculum = {
    version: '2026-01-01',
    subjects: [
      {
        id: 'communication',
        title: '沟通',
        modules: moduleIds.map((id, index) => ({
          id,
          seq: index + 1,
          title: `模块 ${id}`,
          code: id.toUpperCase(),
          desc: '测试模块',
          depth: 'overview',
          aiTier: 'collaborate',
          weight: 1,
          passScore: 80,
          quizDrawSize: 5,
          contentStatus: 'draft',
          sourceRefs: [],
        })),
      },
    ],
  };
  writeFile(root, 'content/curriculum.yaml', JSON.stringify(curriculum));
  return root;
}

function writeFile(root, rel, content) {
  const target = path.join(root, rel);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content);
}

function writeLesson(root, subjectId, moduleId, content) {
  writeFile(
    root,
    `content/lessons/${subjectId}/${moduleId}.yaml`,
    content ??
      JSON.stringify({
        module: moduleId,
        manual: '手册',
        nodes: [],
        questions: [],
        subjectives: [],
        tasks: [],
        glossary: [],
      }),
  );
}

function outPath(root) {
  return path.join(root, 'public/content/growth');
}

afterEach(() => {
  for (const root of createdRoots.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

describe('build-content: lesson 发现与对账', () => {
  it('collectLessonIds 只收集 yaml/yml 并排序', () => {
    const root = makeRoot(['c1', 'c2']);
    writeLesson(root, 'communication', 'c2');
    writeLesson(root, 'communication', 'c1', 'module: c1\n');
    writeFile(root, 'content/lessons/communication/notes.txt', 'ignore');
    const lessons = collectLessonIds(root);
    expect(lessons.map((lesson) => `${lesson.subjectId}/${lesson.moduleId}`)).toEqual([
      'communication/c1',
      'communication/c2',
    ]);
  });

  it('reconcileLessons 同时列出缺失与多余模块', () => {
    const root = makeRoot(['c1', 'c3']);
    writeLesson(root, 'communication', 'c1');
    writeLesson(root, 'communication', 'c2');
    const { missing, extra } = reconcileLessons(loadCurriculum(root), root);
    expect(missing).toEqual(['communication/c3']);
    expect(extra).toEqual(['communication/c2']);
  });
});

describe('build-content: 成功构建', () => {
  it('生成六件套 + curriculum.json + content-pack.json，checksum 可复算', () => {
    const root = makeRoot(['c1']);
    writeLesson(root, 'communication', 'c1');
    const { pack, packPath, written } = buildPack(loadCurriculum(root), root, outPath(root));

    expect(pack.version).toBe('2026-01-01');
    expect(pack.generatedAt).toBe('2026-01-01T00:00:00Z');
    expect(pack.modules.length).toBe(1);
    expect(pack.checksum).toBe(
      crypto.createHash('sha256').update(JSON.stringify(pack.modules)).digest('hex'),
    );
    for (const name of ['meta', 'nodes', 'questions', 'subjectives', 'tasks', 'glossary']) {
      expect(fs.existsSync(path.join(outPath(root), 'communication/c1', `${name}.json`))).toBe(true);
    }
    expect(fs.existsSync(path.join(outPath(root), 'curriculum.json'))).toBe(true);
    expect(fs.existsSync(packPath)).toBe(true);
    expect(written.length).toBe(7);
  });

  it('重复运行字节一致（确定性）', () => {
    const root = makeRoot(['c1']);
    writeLesson(root, 'communication', 'c1');
    const first = buildPack(loadCurriculum(root), root, outPath(root));
    const firstPack = fs.readFileSync(first.packPath, 'utf8');
    const firstMeta = fs.readFileSync(
      path.join(outPath(root), 'communication/c1/meta.json'),
      'utf8',
    );
    const second = buildPack(loadCurriculum(root), root, outPath(root));
    expect(fs.readFileSync(second.packPath, 'utf8')).toBe(firstPack);
    expect(fs.readFileSync(path.join(outPath(root), 'communication/c1/meta.json'), 'utf8')).toBe(
      firstMeta,
    );
  });
});

describe('build-content: 失败不写产物', () => {
  it('缺失 lesson 时退出前报出缺失清单，不写任何产物', () => {
    const root = makeRoot(['c1', 'c2']);
    writeLesson(root, 'communication', 'c1');
    expect(() => buildPack(loadCurriculum(root), root, outPath(root))).toThrow(
      /缺失 lesson 的模块: communication\/c2/,
    );
    expect(fs.existsSync(outPath(root))).toBe(false);
    expect(fs.existsSync(path.join(root, 'content-pack.json'))).toBe(false);
  });

  it('多余 lesson 文件报出多余清单，不写任何产物', () => {
    const root = makeRoot(['c1']);
    writeLesson(root, 'communication', 'c1');
    writeLesson(root, 'communication', 'c9');
    expect(() => buildPack(loadCurriculum(root), root, outPath(root))).toThrow(
      /多余的 lesson 文件: communication\/c9/,
    );
    expect(fs.existsSync(outPath(root))).toBe(false);
    expect(fs.existsSync(path.join(root, 'content-pack.json'))).toBe(false);
  });

  it('YAML 解析失败输出文件路径与行号，保留既有产物不覆盖', () => {
    const root = makeRoot(['c1']);
    writeLesson(root, 'communication', 'c1', 'module: c1\nnodes: [\n');
    // 预置旧产物：失败时不得清空/覆盖
    writeFile(root, 'public/content/growth/stale.txt', 'keep');
    writeFile(root, 'content-pack.json', '{"old":true}');

    let message = '';
    try {
      buildPack(loadCurriculum(root), root, outPath(root));
    } catch (err) {
      message = err.message;
    }
    expect(message).toContain(path.join(root, 'content/lessons/communication/c1.yaml'));
    expect(message).toContain('YAML 解析失败');
    expect(message).toMatch(/\(3:1\)/);
    expect(fs.readFileSync(path.join(outPath(root), 'stale.txt'), 'utf8')).toBe('keep');
    expect(fs.readFileSync(path.join(root, 'content-pack.json'), 'utf8')).toBe('{"old":true}');
    expect(fs.existsSync(path.join(outPath(root), 'communication/c1/meta.json'))).toBe(false);
  });

  it('CLI 以退出码 1 结束并在 stderr 输出对账清单', () => {
    const root = makeRoot(['c1', 'c2']);
    writeLesson(root, 'communication', 'c1');
    const result = spawnSync(
      process.execPath,
      [path.join(REPO_ROOT, 'scripts/build-content.mjs')],
      { cwd: root, encoding: 'utf8' },
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('build failed');
    expect(result.stderr).toContain('缺失 lesson 的模块: communication/c2');
    expect(fs.existsSync(outPath(root))).toBe(false);
  });
});
