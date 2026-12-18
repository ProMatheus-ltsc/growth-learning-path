#!/usr/bin/env node
/**
 * build-content.mjs — 课程生成器（确定性）
 *
 * 输入：content/curriculum.yaml + content/lessons/<subject>/<module>.yaml
 * 输出：public/content/growth/<subject>/<module>/{meta,nodes,questions,subjectives,tasks,glossary}.json
 *       content-pack.json（站点根目录，供 Agent 仓读取；两者均已 gitignore）
 *
 * 确定性约束（TC-004）：
 *   1. checksum = sha256(JSON.stringify(packModules))，packModules 顺序由 curriculum 决定；
 *   2. generatedAt = `${curriculum.version}T00:00:00Z`，禁止使用系统时间；
 *   3. 全部产物先在内存中构建并完成 curriculum↔lesson 对账，随后清空输出目录一次性写入；
 *      任一解析/校验/写入失败都以退出码 1 结束，且不留下半成品。
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import yaml from 'js-yaml';

const ROOT = process.cwd();
const OUT = path.join(ROOT, 'public/content/growth');
const CURRICULUM_PATH = path.join(ROOT, 'content/curriculum.yaml');

/** 深度档 → [nodes, questions, subjectives, tasks] 最低数量 */
export const QUOTA = {
  deep: [8, 48, 6, 3],
  standard: [6, 36, 5, 2],
  overview: [4, 20, 3, 1],
};

export const COUNT_KEYS = ['nodes', 'questions', 'subjectives', 'tasks'];

/** 读取 YAML 并附带文件路径；解析错误保留 js-yaml 的行列信息。 */
function readYaml(filePath, label) {
  let text;
  try {
    text = fs.readFileSync(filePath, 'utf8');
  } catch (err) {
    throw new Error(`${filePath}: ${label}读取失败：${err.message}`);
  }
  try {
    return yaml.load(text);
  } catch (err) {
    throw new Error(`${filePath}: ${label} YAML 解析失败：${err.message}`);
  }
}

export function loadCurriculum(root = ROOT) {
  return readYaml(path.join(root, 'content/curriculum.yaml'), 'curriculum');
}

export function flattenModules(curriculum) {
  return curriculum.subjects.flatMap((s) =>
    (s.modules || []).map((m) => ({ ...m, subjectId: s.id })),
  );
}

/** 扫描 content/lessons/<subject>/<module>.y(a)ml，返回文件清单（确定性排序）。 */
export function collectLessonIds(root = ROOT) {
  const base = path.join(root, 'content/lessons');
  if (!fs.existsSync(base)) return [];
  const lessons = [];
  const subjects = fs
    .readdirSync(base, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  for (const subjectId of subjects) {
    const dir = path.join(base, subjectId);
    const files = fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => entry.name)
      .sort();
    for (const file of files) {
      const match = /^(.+)\.(ya?ml)$/.exec(file);
      if (!match) continue;
      lessons.push({ subjectId, moduleId: match[1], file: path.join(dir, file) });
    }
  }
  return lessons;
}

/**
 * curriculum ↔ lesson 反向对账（F-009 failureModes）：
 * 返回缺失（curriculum 有、lesson 无）与多余（lesson 有、curriculum 无）模块 id，
 * 调用方在写任何产物之前据此中断构建。
 */
export function reconcileLessons(curriculum, root = ROOT) {
  const expected = flattenModules(curriculum).map((m) => `${m.subjectId}/${m.id}`);
  const lessons = collectLessonIds(root);
  const actual = lessons.map((lesson) => `${lesson.subjectId}/${lesson.moduleId}`);
  const expectedSet = new Set(expected);
  const actualSet = new Set(actual);
  return {
    lessons,
    missing: expected.filter((id) => !actualSet.has(id)).sort(),
    extra: actual.filter((id) => !expectedSet.has(id)).sort(),
  };
}

export function assertQuota(mod, lesson, quota = QUOTA) {
  const min = quota[mod.depth];
  if (!min) throw new Error(`${mod.id}: depth 非法 ${mod.depth}`);
  const counts = COUNT_KEYS.map((k) => (lesson[k] || []).length);
  counts.forEach((n, i) => {
    if (n < min[i]) {
      throw new Error(`${mod.id} 配额不足: ${COUNT_KEYS[i]} ${n}/${min[i]}（depth=${mod.depth}）`);
    }
  });
  return counts;
}

/** curriculum.json 模块条目：与 meta.json 同构的页面索引字段（不含 sourceRefs） */
function toIndexModule(meta) {
  return {
    id: meta.id,
    seq: meta.seq,
    title: meta.title,
    code: meta.code,
    desc: meta.desc,
    depth: meta.depth,
    aiTier: meta.aiTier,
    weight: meta.weight,
    passScore: meta.passScore,
    quizDrawSize: meta.quizDrawSize,
    contentStatus: meta.contentStatus,
  };
}

export function buildPack(curriculum, root = ROOT, out = OUT) {
  const { lessons, missing, extra } = reconcileLessons(curriculum, root);
  if (missing.length > 0 || extra.length > 0) {
    const parts = [];
    if (missing.length > 0) parts.push(`缺失 lesson 的模块: ${missing.join(', ')}`);
    if (extra.length > 0) parts.push(`多余的 lesson 文件: ${extra.join(', ')}`);
    throw new Error(`lesson 对账失败（${parts.join('；')}）`);
  }
  const lessonByKey = new Map(
    lessons.map((lesson) => [`${lesson.subjectId}/${lesson.moduleId}`, lesson.file]),
  );

  const modules = flattenModules(curriculum);
  const packModules = [];
  const indexModulesBySubject = new Map();
  // 全部内容先在内存中构建；任何解析/配额错误都不会触碰输出目录。
  const payloads = new Map();

  for (const mod of modules) {
    const lessonPath = lessonByKey.get(`${mod.subjectId}/${mod.id}`);
    const lesson = readYaml(lessonPath, 'lesson') || {};
    if (lesson.module !== mod.id) {
      throw new Error(`${lessonPath}: module 字段(${lesson.module}) 与模块 ID(${mod.id}) 不一致`);
    }
    if (mod.contentStatus === 'full') assertQuota(mod, lesson);

    const dir = path.join(out, mod.subjectId, mod.id);
    const meta = {
      id: mod.id,
      seq: mod.seq,
      subjectId: mod.subjectId,
      title: mod.title,
      code: mod.code,
      desc: mod.desc,
      depth: mod.depth,
      aiTier: mod.aiTier,
      weight: mod.weight,
      passScore: mod.passScore,
      quizDrawSize: mod.quizDrawSize,
      contentStatus: mod.contentStatus,
      sourceRefs: mod.sourceRefs || [],
    };
    const files = {
      meta,
      nodes: lesson.nodes || [],
      questions: lesson.questions || [],
      subjectives: lesson.subjectives || [],
      tasks: lesson.tasks || [],
      glossary: lesson.glossary || [],
    };
    for (const [name, value] of Object.entries(files)) {
      payloads.set(path.join(dir, `${name}.json`), JSON.stringify(value, null, 2));
    }
    if (!indexModulesBySubject.has(mod.subjectId)) indexModulesBySubject.set(mod.subjectId, []);
    indexModulesBySubject.get(mod.subjectId).push(toIndexModule(meta));
    packModules.push({
      subject: mod.subjectId,
      module: mod.id,
      title: mod.title,
      depth: mod.depth,
      aiTier: mod.aiTier,
      sourceRefs: meta.sourceRefs,
      manual: lesson.manual,
      counts: {
        nodes: (lesson.nodes || []).length,
        questions: (lesson.questions || []).length,
        subjectives: (lesson.subjectives || []).length,
        tasks: (lesson.tasks || []).length,
      },
    });
  }

  // 运行期课程索引（R22）：Home/Subject 的唯一数据源。
  // 落在 public/content/growth/ 内（TC-007 允许前缀），不在 TC-004 的模块 JSON sha 比对 glob 内。
  // 全部 6 个 subject 均列出；modules 顺序同 curriculum。
  const curriculumIndex = {
    version: curriculum.version,
    subjects: (curriculum.subjects || []).map((subject) => ({
      id: subject.id,
      title: subject.title,
      modules: indexModulesBySubject.get(subject.id) || [],
    })),
  };
  const curriculumIndexPath = path.join(out, 'curriculum.json');
  payloads.set(curriculumIndexPath, JSON.stringify(curriculumIndex, null, 2));

  // 确定性：只依赖 modules 的稳定序列化，与系统时间、文件系统顺序无关。
  const canonical = JSON.stringify(packModules);
  const checksum = crypto.createHash('sha256').update(canonical).digest('hex');
  const pack = {
    version: curriculum.version,
    generatedAt: `${curriculum.version}T00:00:00Z`,
    checksum,
    modules: packModules,
  };
  const packPath = path.join(root, 'content-pack.json');

  const written = [];
  try {
    fs.rmSync(out, { recursive: true, force: true });
    for (const [target, content] of payloads) {
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, content);
      written.push(target);
    }
    // content-pack.json 最后写入：它存在即代表模块产物已完整落盘。
    fs.writeFileSync(packPath, JSON.stringify(pack, null, 2));
  } catch (err) {
    try {
      fs.rmSync(out, { recursive: true, force: true });
      fs.rmSync(packPath, { force: true });
    } catch {
      // 清理失败不掩盖原始写入错误
    }
    throw new Error(`写入产物失败（已清理半成品）：${err.message}`);
  }
  return { pack, packPath, written };
}

function main() {
  const curriculum = loadCurriculum();
  const { pack, packPath, written } = buildPack(curriculum);
  console.log(
    `built ${pack.modules.length} modules, ${written.length} json files, checksum=${pack.checksum}`,
  );
  console.log(`pack: ${path.relative(ROOT, packPath)}`);
  return 0;
}

const invokedDirectly =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invokedDirectly) {
  try {
    process.exitCode = main();
  } catch (err) {
    console.error(`build failed: ${err.message}`);
    process.exitCode = 1;
  }
}
