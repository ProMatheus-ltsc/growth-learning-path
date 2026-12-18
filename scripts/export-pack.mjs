#!/usr/bin/env node
/**
 * export-pack.mjs — 导出前守门与 checksum 复算
 *
 * 约束：
 *   1. content-pack.json 必须已由 build-content.mjs 生成；
 *   2. curriculum 的 22 个模块必须全部 contentStatus=full，且全部进入 pack；
 *   3. checksum 复算算法固定为 sha256(JSON.stringify(pack.modules))，与 build 完全一致；
 *   4. 不写系统时间、不改 pack 内容，只在通过时打印导出信息。
 *
 * 用法：node scripts/export-pack.mjs    （npm run pack）
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import yaml from 'js-yaml';

const EXPECTED_MODULES = 22;

export function checksumOf(modules) {
  return crypto.createHash('sha256').update(JSON.stringify(modules)).digest('hex');
}

export function verifyExport(root = process.cwd()) {
  const errors = [];
  const curriculumPath = path.join(root, 'content/curriculum.yaml');
  const packPath = path.join(root, 'content-pack.json');
  if (!fs.existsSync(packPath)) {
    return { errors: [`缺少 content-pack.json（先运行 npm run content:build）`] };
  }
  const curriculum = yaml.load(fs.readFileSync(curriculumPath, 'utf8'));
  const modules = curriculum.subjects.flatMap((s) =>
    (s.modules || []).map((m) => ({ ...m, subjectId: s.id })),
  );
  const pack = JSON.parse(fs.readFileSync(packPath, 'utf8'));

  if (modules.length !== EXPECTED_MODULES) {
    errors.push(`curriculum 模块数 ${modules.length}/${EXPECTED_MODULES}`);
  }
  const notFull = modules.filter((m) => m.contentStatus !== 'full').map((m) => m.id);
  if (notFull.length) errors.push(`仍有未 full 模块: ${notFull.join(',')}`);

  if (!Array.isArray(pack.modules)) {
    errors.push('pack.modules 不是数组');
  } else {
    if (pack.modules.length !== modules.length) {
      errors.push(`pack 模块数 ${pack.modules.length} 与 curriculum ${modules.length} 不一致（重跑 content:build）`);
    }
    const missing = modules.filter((m) => !pack.modules.some((p) => p.module === m.id)).map((m) => m.id);
    if (missing.length) errors.push(`pack 缺少模块: ${missing.join(',')}`);
    if (pack.version !== curriculum.version) {
      errors.push(`pack.version(${pack.version}) 与 curriculum.version(${curriculum.version}) 不一致`);
    }
    const expectedAt = `${curriculum.version}T00:00:00Z`;
    if (pack.generatedAt !== expectedAt) {
      errors.push(`pack.generatedAt(${pack.generatedAt}) 应为 ${expectedAt}（禁止系统时间）`);
    }
    const recomputed = checksumOf(pack.modules);
    if (recomputed !== pack.checksum) {
      errors.push(`checksum 不一致: 文件 ${pack.checksum}, 复算 ${recomputed}`);
    }
  }
  return { errors, pack, packPath, modules };
}

function main() {
  const { errors, pack, packPath } = verifyExport();
  if (errors.length) {
    console.error(errors.join('\n'));
    return 1;
  }
  console.log(`export-pack ok: ${pack.modules.length} modules, checksum=${pack.checksum}`);
  console.log(`pack: ${path.relative(process.cwd(), packPath)}`);
  return 0;
}

const invokedDirectly =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invokedDirectly) {
  try {
    process.exitCode = main();
  } catch (err) {
    console.error(`export-pack failed: ${err.stack || err.message}`);
    process.exitCode = 1;
  }
}
