#!/usr/bin/env node
/**
 * content-check.mjs — 课程内容契约校验
 *
 * 用法：
 *   node scripts/content-check.mjs --all                    仅校验 curriculum 中 contentStatus=full 的模块
 *   node scripts/content-check.mjs --all --require-22       额外要求 full 模块数达到 22（收口阶段使用）
 *   node scripts/content-check.mjs --module c1             只校验指定模块（draft 也校验，覆盖 --all）
 *
 * 注意（裁决 R2）：--all 不硬编码“full<22 失败”，该断言只在显式传 --require-22 时启用。
 * 语义校验以 lesson YAML 为准，同时核对 public/content/growth 下的 6 个生成物是否与之一致。
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import yaml from 'js-yaml';

export const AI_TIERS = ['delegate', 'collaborate', 'human'];
export const TIER_ORDER = { delegate: 0, collaborate: 1, human: 2 };
export const DEPTHS = ['deep', 'standard', 'overview'];
export const QUESTION_TYPES = ['single', 'multiple', 'boolean'];
export const COUNT_KEYS = ['nodes', 'questions', 'subjectives', 'tasks'];

/** 深度档最低配额，顺序同 COUNT_KEYS */
export const QUOTA = {
  deep: [8, 48, 6, 3],
  standard: [6, 36, 5, 2],
  overview: [4, 20, 3, 1],
};

/** 每节点最少关联题目数（D5 硬门） */
export const MIN_QUESTIONS_PER_NODE = 3;
/** humanGuide 五段体例的四个小节标记（按顺序出现） */
export const HUMAN_GUIDE_MARKERS = [
  '**为什么必须由人掌握**',
  '**要练到什么程度**',
  '**常见误区**',
  '**自检**',
];

/** humanGuide 体例校验：非空、四标记按序、相邻标记间与末段均有正文；合法返回 null */
export function checkHumanGuide(guide) {
  if (typeof guide !== 'string' || !guide.trim()) return 'humanGuide 必须为非空字符串';
  const positions = [];
  for (const marker of HUMAN_GUIDE_MARKERS) {
    const index = guide.indexOf(marker);
    if (index < 0) return `humanGuide 缺少小节标记: ${marker}`;
    positions.push(index);
  }
  for (let i = 1; i < positions.length; i += 1) {
    if (positions[i] <= positions[i - 1]) return 'humanGuide 小节标记顺序不对';
  }
  const stripLead = (text) => text.replace(/^[:：\s]*/, '');
  for (let i = 0; i < positions.length - 1; i += 1) {
    const start = positions[i] + HUMAN_GUIDE_MARKERS[i].length;
    const body = stripLead(guide.slice(start, positions[i + 1]));
    if (!body.trim()) {
      return `humanGuide 「${HUMAN_GUIDE_MARKERS[i]}」与「${HUMAN_GUIDE_MARKERS[i + 1]}」之间缺正文`;
    }
  }
  const lastIndex = positions.length - 1;
  const lastStart = positions[lastIndex] + HUMAN_GUIDE_MARKERS[lastIndex].length;
  if (!stripLead(guide.slice(lastStart)).trim()) {
    return `humanGuide 「${HUMAN_GUIDE_MARKERS[lastIndex]}」缺少正文`;
  }
  return null;
}

export function loadCurriculum(root = process.cwd()) {
  return yaml.load(fs.readFileSync(path.join(root, 'content/curriculum.yaml'), 'utf8'));
}

export function flattenModules(curriculum) {
  return curriculum.subjects.flatMap((s) =>
    (s.modules || []).map((m) => ({ ...m, subjectId: s.id })),
  );
}

function exists(p) {
  try {
    fs.accessSync(p);
    return true;
  } catch {
    return false;
  }
}

function checkSourceRef(ref, owner, root, errors) {
  const p = path.join(root, ref);
  if (!exists(p)) {
    errors.push(`${owner}: 快照缺失 ${ref}`);
    return;
  }
  const head = fs.readFileSync(p, 'utf8').slice(0, 400);
  if (!/yuque_url:\s*https?:\/\//.test(head)) errors.push(`${owner}: ${ref} 缺 yuque_url`);
}

/**
 * 纯函数校验：给定 lesson 对象与模块配置，返回 { errors, counts }。
 * 不读文件（除 options.checkSources=true 时校验 sourceRefs 存在性）。
 */
export function validateLesson(lesson, moduleConfig = {}, options = {}) {
  const root = options.root || process.cwd();
  const checkSources = options.checkSources !== false;
  const enforceQuota =
    options.enforceQuota !== undefined
      ? options.enforceQuota
      : moduleConfig.contentStatus === 'full';
  const errors = [];
  const id = moduleConfig.id || (lesson && lesson.module) || '?';
  const counts = { nodes: 0, questions: 0, subjectives: 0, tasks: 0 };

  if (!lesson || typeof lesson !== 'object') {
    return { errors: [`${id}: lesson 为空`], counts };
  }

  if (moduleConfig.id && lesson.module !== moduleConfig.id) {
    errors.push(`${id}: lesson.module=${lesson.module} 与模块 ID 不一致`);
  }

  const manual = typeof lesson.manual === 'string' ? lesson.manual : '';
  const manualLines = manual.split('\n').filter((l) => l.trim()).length;
  if (manualLines < 8) errors.push(`${id}: manual 不足 8 行（${manualLines}）`);

  const nodes = Array.isArray(lesson.nodes) ? lesson.nodes : [];
  const questions = Array.isArray(lesson.questions) ? lesson.questions : [];
  const subjectives = Array.isArray(lesson.subjectives) ? lesson.subjectives : [];
  const tasks = Array.isArray(lesson.tasks) ? lesson.tasks : [];
  const glossary = Array.isArray(lesson.glossary) ? lesson.glossary : [];
  counts.nodes = nodes.length;
  counts.questions = questions.length;
  counts.subjectives = subjectives.length;
  counts.tasks = tasks.length;

  if (enforceQuota) {
    const min = QUOTA[moduleConfig.depth];
    if (!min) {
      errors.push(`${id}: depth 非法（无法核对配额）: ${moduleConfig.depth}`);
    } else {
      COUNT_KEYS.forEach((key, i) => {
        if (counts[key] < min[i]) {
          errors.push(`${id} 配额不足: ${key} ${counts[key]}/${min[i]}（depth=${moduleConfig.depth}）`);
        }
      });
    }
  }

  // ---- 节点 ----
  const seenNode = new Set();
  for (const n of nodes) {
    if (!n || typeof n !== 'object') {
      errors.push(`${id}: 存在非法节点（非对象）`);
      continue;
    }
    const nid = n.id || `${id}:<无 id 节点>`;
    if (!n.id) errors.push(`${id}: 节点缺 id`);
    else if (seenNode.has(n.id)) errors.push(`${nid}: 节点 id 重复`);
    if (n.id) seenNode.add(n.id);
    if (!n.title || !String(n.title).trim()) errors.push(`${nid}: 缺 title`);
    if (!Number.isInteger(n.seq) || n.seq < 1) errors.push(`${nid}: seq 非法`);
    if (!Number.isInteger(n.durationMin) || n.durationMin < 1) errors.push(`${nid}: durationMin 非法`);
    if (!n.content || !String(n.content).trim()) errors.push(`${nid}: 缺 content`);
    const guideError = checkHumanGuide(n.humanGuide);
    if (guideError) errors.push(`${nid}: ${guideError}`);
    for (const key of ['aiDoes', 'humanMust', 'verify']) {
      const v = n.aiRole && n.aiRole[key];
      if (!Array.isArray(v) || v.length === 0) errors.push(`${nid}: aiRole.${key} 为空`);
    }
    if (!n.aiRole || typeof n.aiRole.prompt !== 'string' || !n.aiRole.prompt.trim()) {
      errors.push(`${nid}: aiRole.prompt 为空`);
    }
    if (n.aiTier !== undefined) {
      if (!AI_TIERS.includes(n.aiTier)) {
        errors.push(`${nid}: aiTier 非法 ${n.aiTier}`);
      } else if (
        moduleConfig.aiTier &&
        TIER_ORDER[n.aiTier] < TIER_ORDER[moduleConfig.aiTier]
      ) {
        errors.push(`${nid}: 节点 aiTier(${n.aiTier}) 不能比模块(${moduleConfig.aiTier}) 更代劳`);
      }
    }
    if (checkSources) {
      const refs = n.sourceRefs || [];
      if (refs.length === 0) errors.push(`${nid}: 节点缺 sourceRefs（需至少 1 条原文快照）`);
      for (const ref of refs) checkSourceRef(ref, nid, root, errors);
    }
  }

  // ---- 节点顺序 ----
  // nodes 数组顺序即学习页展示顺序（build-content 原样输出）；seq 必须从 1 起与数组顺序逐位一致。
  for (let i = 0; i < nodes.length; i += 1) {
    const n = nodes[i];
    if (!n || typeof n !== 'object') continue;
    const nid = n.id || `${id}:<第 ${i + 1} 个节点>`;
    if (n.seq !== i + 1) {
      errors.push(
        `${nid}: 节点顺序与 seq 不一致（数组第 ${i + 1} 位，seq=${n.seq}，要求从 1 连续递增且数组顺序与 seq 一致）`,
      );
    }
  }

  // ---- 客观题 ----
  const seenQuestion = new Set();
  for (const q of questions) {
    if (!q || typeof q !== 'object') {
      errors.push(`${id}: 存在非法题目（非对象）`);
      continue;
    }
    const qid = q.id || `${id}:<无 id 题目>`;
    if (!q.id) errors.push(`${id}: 题目缺 id`);
    else if (seenQuestion.has(q.id)) errors.push(`${qid}: 题目 id 重复`);
    if (q.id) seenQuestion.add(q.id);
    if (!QUESTION_TYPES.includes(q.type)) errors.push(`${qid}: type 非法 ${q.type}`);
    if (!q.stem || !String(q.stem).trim()) errors.push(`${qid}: 缺题干`);
    const options = Array.isArray(q.options) ? q.options : [];
    if (options.length < 2) errors.push(`${qid}: 选项不足 2 个`);
    const answer = Array.isArray(q.answer) ? q.answer : [];
    if (answer.length === 0) {
      errors.push(`${qid}: answer 为空`);
    } else if (answer.some((i) => !Number.isInteger(i) || i < 0 || i >= options.length)) {
      errors.push(`${qid}: answer 越界（options=${options.length}, answer=[${answer.join(',')}]）`);
    }
    if (q.type === 'single' && answer.length !== 1) errors.push(`${qid}: single 题必须且只能有 1 个答案`);
    if (q.type === 'boolean' && options.length !== 2) errors.push(`${qid}: boolean 题必须有 2 个选项`);
    if (!q.explanation || !String(q.explanation).trim()) errors.push(`${qid}: 缺解析`);
    if (!AI_TIERS.includes(q.aiTier)) errors.push(`${qid}: aiTier 非法 ${q.aiTier}`);
    if (q.isEnglish !== undefined && typeof q.isEnglish !== 'boolean') {
      errors.push(`${qid}: isEnglish 必须是布尔值`);
    }
    if (q.isEnglish === true && (!q.explanation || !String(q.explanation).trim())) {
      errors.push(`${qid}: 英语题缺解析`);
    }
    if (q.nodeId === undefined) {
      errors.push(`${qid}: 缺少 nodeId`);
    } else if (typeof q.nodeId !== 'string' || !q.nodeId.trim()) {
      errors.push(`${qid}: nodeId 必须为非空字符串`);
    } else if (!seenNode.has(q.nodeId)) {
      errors.push(`${qid}: nodeId 不在本模块节点中（${q.nodeId}）`);
    }
  }

  // 每个节点至少 MIN_QUESTIONS_PER_NODE 道关联题目（学习页「本节小测」按 nodeId 抽题）
  const questionCountByNode = new Map();
  for (const q of questions) {
    if (q && typeof q.nodeId === 'string' && seenNode.has(q.nodeId)) {
      questionCountByNode.set(q.nodeId, (questionCountByNode.get(q.nodeId) || 0) + 1);
    }
  }
  for (const nid of seenNode) {
    const count = questionCountByNode.get(nid) || 0;
    if (count === 0) {
      errors.push(
        `${id}: 节点 ${nid} 没有关联题目（需在 questions 中为该节点至少标注 ${MIN_QUESTIONS_PER_NODE} 道题的 nodeId）`,
      );
    } else if (count < MIN_QUESTIONS_PER_NODE) {
      errors.push(
        `${id}: 节点 ${nid} 关联题目 ${count}/${MIN_QUESTIONS_PER_NODE}（需在 questions 中为该节点至少标注 ${MIN_QUESTIONS_PER_NODE} 道题的 nodeId）`,
      );
    }
  }

  // ---- 主观题 ----
  for (const s of subjectives) {
    const sid = (s && s.id) || `${id}:<无 id 主观题>`;
    if (!s || typeof s !== 'object') {
      errors.push(`${id}: 存在非法主观题（非对象）`);
      continue;
    }
    if (!s.aiAssist || !s.aiAssist.canDo || !s.aiAssist.cannotDo) {
      errors.push(`${sid}: aiAssist 不完整（需 canDo + cannotDo）`);
    }
    if (!Array.isArray(s.points) || s.points.length < 2) errors.push(`${sid}: points 不足 2 条`);
    if (!s.scenario || !String(s.scenario).trim()) errors.push(`${sid}: 缺 scenario`);
    if (!s.reference || !String(s.reference).trim()) errors.push(`${sid}: 缺 reference`);
  }

  // ---- 任务 ----
  for (const t of tasks) {
    const tid = (t && t.id) || `${id}:<无 id 任务>`;
    if (!t || typeof t !== 'object') {
      errors.push(`${id}: 存在非法任务（非对象）`);
      continue;
    }
    if (!Array.isArray(t.aiWorkflow) || t.aiWorkflow.length === 0) errors.push(`${tid}: 任务缺 aiWorkflow`);
    if (!Array.isArray(t.humanCheck) || t.humanCheck.length === 0) errors.push(`${tid}: 任务缺 humanCheck`);
    if (!Array.isArray(t.deliverables) || t.deliverables.length === 0) errors.push(`${tid}: 任务缺 deliverables`);
    if (!t.evaluateHint || !String(t.evaluateHint).trim()) errors.push(`${tid}: 任务缺 evaluateHint`);
  }

  // ---- 术语 ----
  if (glossary.length < 8) errors.push(`${id}: 术语不足 8 条（${glossary.length}）`);
  for (const g of glossary) {
    const gid = (g && g.id) || `${id}:<无 id 术语>`;
    if (!g || !g.en || !g.cn || !g.meaning) errors.push(`${gid}: 术语字段不完整（en/cn/meaning）`);
  }

  // ---- 模块级快照 ----
  if (checkSources) {
    const refs = moduleConfig.sourceRefs || [];
    if (moduleConfig.contentStatus === 'full' && refs.length === 0) {
      errors.push(`${id}: full 模块缺 sourceRefs`);
    }
    for (const ref of refs) checkSourceRef(ref, id, root, errors);
  }

  return { errors, counts };
}

/** 读生成物并与 lesson 交叉核对；返回 { errors, counts, files } */
export function checkModule(moduleConfig, subjectId, options = {}) {
  const root = options.root || process.cwd();
  const errors = [];
  const lessonPath = path.join(root, 'content/lessons', subjectId, `${moduleConfig.id}.yaml`);
  if (!exists(lessonPath)) {
    return { errors: [`${moduleConfig.id}: 缺 lesson 文件 ${path.relative(root, lessonPath)}`], counts: null };
  }
  const lesson = yaml.load(fs.readFileSync(lessonPath, 'utf8'));
  const result = validateLesson(lesson, moduleConfig, {
    root,
    checkSources: options.checkSources,
    enforceQuota: options.enforceQuota !== undefined ? options.enforceQuota : true,
  });
  errors.push(...result.errors);

  const dir = path.join(root, 'public/content/growth', subjectId, moduleConfig.id);
  if (!exists(dir)) {
    errors.push(`${moduleConfig.id}: 未生成（先运行 npm run content:build）`);
    return { errors, counts: result.counts };
  }
  const names = ['meta', 'nodes', 'questions', 'subjectives', 'tasks', 'glossary'];
  const read = {};
  for (const name of names) {
    const p = path.join(dir, `${name}.json`);
    if (!exists(p)) {
      errors.push(`${moduleConfig.id}: 生成物缺 ${name}.json`);
      continue;
    }
    try {
      read[name] = JSON.parse(fs.readFileSync(p, 'utf8'));
    } catch (err) {
      errors.push(`${moduleConfig.id}: ${name}.json 解析失败 ${err.message}`);
    }
  }
  if (read.meta) {
    if (read.meta.id !== moduleConfig.id) errors.push(`${moduleConfig.id}: meta.id 不一致`);
    if (read.meta.contentStatus !== moduleConfig.contentStatus) {
      errors.push(`${moduleConfig.id}: meta.contentStatus 与 curriculum 不一致（生成物过期，请重跑 content:build）`);
    }
    if (!DEPTHS.includes(read.meta.depth)) errors.push(`${moduleConfig.id}: meta.depth 非法`);
    if (!AI_TIERS.includes(read.meta.aiTier)) errors.push(`${moduleConfig.id}: meta.aiTier 非法`);
  }
  for (const key of COUNT_KEYS) {
    if (Array.isArray(read[key]) && read[key].length !== result.counts[key]) {
      errors.push(
        `${moduleConfig.id}: ${key}.json 数量(${read[key].length}) 与 lesson(${result.counts[key]}) 不一致（生成物过期）`,
      );
    }
  }
  return { errors, counts: result.counts };
}

export function main(argv = process.argv.slice(2), options = {}) {
  const root = options.root || process.cwd();
  const all = argv.includes('--all');
  const require22 = argv.includes('--require-22');
  const idx = argv.indexOf('--module');
  const only = idx >= 0 ? argv[idx + 1] : null;

  if (!all && !only) {
    console.error('用法: node scripts/content-check.mjs --all [--require-22] | --module <id>');
    return 2;
  }

  const curriculum = loadCurriculum(root);
  const modules = flattenModules(curriculum);
  const errors = [];
  let checked = 0;
  let full = 0;

  if (only) {
    const hit = modules.find((m) => m.id === only);
    if (!hit) {
      errors.push(`未知模块: ${only}（不在 curriculum 中）`);
    } else {
      const r = checkModule(hit, hit.subjectId, { root, enforceQuota: true });
      errors.push(...r.errors);
      checked += 1;
      if (hit.contentStatus === 'full') full += 1;
    }
  } else {
    if ((curriculum.subjects || []).length !== 7) {
      errors.push(`课题数 ${(curriculum.subjects || []).length}/7`);
    }
    if (modules.length !== 22) errors.push(`模块数 ${modules.length}/22`);
    for (const m of modules) {
      if (m.contentStatus !== 'full') continue;
      full += 1;
      const r = checkModule(m, m.subjectId, { root, enforceQuota: true });
      errors.push(...r.errors);
      checked += 1;
    }
    if (require22 && full < 22) errors.push(`full 模块 ${full}/22（--require-22）`);
  }

  if (errors.length) {
    console.error(errors.join('\n'));
    return 1;
  }
  const scope = only ? `module ${only}` : `all(full-only, require22=${require22})`;
  console.log(`content-check ok (${scope}, checked=${checked}, full=${full})`);
  return 0;
}

const invokedDirectly =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invokedDirectly) {
  try {
    process.exitCode = main();
  } catch (err) {
    console.error(`content-check failed: ${err.stack || err.message}`);
    process.exitCode = 1;
  }
}
