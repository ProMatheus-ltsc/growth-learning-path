#!/usr/bin/env node
/**
 * verify-contract.mjs — 用 ajv 编译 content-pack schema 并校验 content-pack.json
 *
 * 检查项：
 *   1. schema 本身可编译（additionalProperties: false、checksum 64 位 hex 等）；
 *   2. 顶层无多余字段；modules[].counts 完整且满足深度档位（deep 8/48/6/3 等）；
 *   3. manual 至少 8 行（schema 只约束长度，行数在此补检查）；
 *   4. module 不重复，且能在 curriculum 中找到同 id 同 depth 的配置。
 *
 * 用法：node scripts/verify-contract.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import Ajv from 'ajv';
import yaml from 'js-yaml';

export const QUOTA = {
  deep: [8, 48, 6, 3],
  standard: [6, 36, 5, 2],
  overview: [4, 20, 3, 1],
};
export const COUNT_KEYS = ['nodes', 'questions', 'subjectives', 'tasks'];

export function verifyPack(root = process.cwd()) {
  const errors = [];
  const schemaPath = path.join(root, 'schemas/content-pack.schema.json');
  const packPath = path.join(root, 'content-pack.json');
  const curriculumPath = path.join(root, 'content/curriculum.yaml');
  for (const p of [schemaPath, packPath, curriculumPath]) {
    if (!fs.existsSync(p)) return { errors: [`缺少文件: ${path.relative(root, p)}`] };
  }

  const schema = JSON.parse(fs.readFileSync(schemaPath, 'utf8'));
  const pack = JSON.parse(fs.readFileSync(packPath, 'utf8'));
  const curriculum = yaml.load(fs.readFileSync(curriculumPath, 'utf8'));

  const ajv = new Ajv({ allErrors: true, strict: false });
  let validate;
  try {
    validate = ajv.compile(schema);
  } catch (err) {
    return { errors: [`schema 编译失败: ${err.message}`] };
  }
  if (!validate(pack)) {
    for (const e of validate.errors || []) {
      errors.push(`schema: ${e.instancePath || '/'} ${e.message}`);
    }
  }

  const modules = curriculum.subjects.flatMap((s) =>
    (s.modules || []).map((m) => ({ ...m, subjectId: s.id })),
  );
  const seen = new Set();
  for (const m of pack.modules || []) {
    if (seen.has(m.module)) errors.push(`${m.module}: pack 内模块重复`);
    seen.add(m.module);
    const cfg = modules.find((x) => x.id === m.module);
    if (!cfg) {
      errors.push(`${m.module}: curriculum 中不存在`);
      continue;
    }
    if (cfg.depth !== m.depth) errors.push(`${m.module}: depth(${m.depth}) 与 curriculum(${cfg.depth}) 不一致`);
    if (cfg.aiTier !== m.aiTier) errors.push(`${m.module}: aiTier(${m.aiTier}) 与 curriculum(${cfg.aiTier}) 不一致`);
    const min = QUOTA[m.depth];
    if (!min) {
      errors.push(`${m.module}: depth 非法 ${m.depth}`);
    } else {
      COUNT_KEYS.forEach((key, i) => {
        const n = m.counts ? m.counts[key] : undefined;
        if (!Number.isInteger(n) || n < min[i]) {
          errors.push(`${m.module}: counts.${key}=${n} 未达 ${m.depth} 配额 ${min[i]}`);
        }
      });
    }
    const manualLines = String(m.manual || '')
      .split('\n')
      .filter((l) => l.trim()).length;
    if (manualLines < 8) errors.push(`${m.module}: manual 不足 8 行（${manualLines}）`);
  }

  return { errors, pack, moduleCount: (pack.modules || []).length };
}

function main() {
  const { errors, pack, moduleCount } = verifyPack();
  if (errors.length) {
    console.error(errors.join('\n'));
    return 1;
  }
  console.log(`verify-contract ok: ${moduleCount} modules, checksum=${pack.checksum}`);
  return 0;
}

const invokedDirectly =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invokedDirectly) {
  try {
    process.exitCode = main();
  } catch (err) {
    console.error(`verify-contract failed: ${err.stack || err.message}`);
    process.exitCode = 1;
  }
}
