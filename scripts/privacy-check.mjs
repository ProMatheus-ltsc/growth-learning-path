#!/usr/bin/env node
/**
 * privacy-check.mjs — 隐私与专名扫描
 *
 * 扫描范围：content/**\/*.{md,yaml,yml,json} 与 public/content/growth/**\/*.json
 * 命中规则：
 *   1. 金额            \\d+(\\.\\d+)?\\s*万
 *   2. 连续长数字      \\d{6,}
 *   3. 手机号          1[3-9]\\d{9}
 *   4. 邮箱
 *   5. 账户/持仓      持仓|成本价|账户余额|总资产|收益率+数字
 *   6. 隐私字段        总资产|家庭住址|身份证
 *   7. 家庭成员称呼+姓名（保守式：称呼 + “叫/是/：” + 2~4 汉字）
 *   8. 公司/项目专名   逐行读取 content/privacy-deny.txt（大小写不敏感，# 注释）
 *
 * 例外：同一行含 privacy-allow 标记的行跳过（仅限教学算例，如“本金 10 万元”）。
 * 用法：node scripts/privacy-check.mjs [--all]（--all 为兼容 npm 脚本的显式全量开关，默认即全量）
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const DEFAULT_ROOTS = ['content', 'public/content/growth'];
export const SCAN_EXT = /\.(md|ya?ml|json)$/;
export const ALLOW_MARKER = /privacy-allow/;
export const DENY_FILE = 'content/privacy-deny.txt';

export const BASE_PATTERNS = [
  { label: '金额', re: /\d+(\.\d+)?\s*万/, maskUrls: true },
  { label: '连续长数字', re: /\d{6,}/, maskUrls: true },
  { label: '手机号', re: /1[3-9]\d{9}/, maskUrls: true },
  { label: '邮箱', re: /[\w.+-]+@[\w-]+\.[\w.]+/, maskUrls: true },
  { label: '账户/持仓', re: /(持仓|成本价|账户余额|总资产|收益率\s*\d)/, maskUrls: false },
  { label: '隐私字段', re: /(总资产|家庭住址|身份证)/, maskUrls: false },
  {
    label: '家庭成员+姓名',
    re: /(爸爸|妈妈|父亲|母亲|妻子|丈夫|老婆|老公|儿子|女儿|哥哥|姐姐|弟弟|妹妹)\s*[叫是：:]\s*[\u4e00-\u9fa5]{2,4}/,
    maskUrls: false,
  },
];

/** 把行内 http(s) 链接替换为占位符，避免语雀登录名/文档 slug 中的长数字被误判为账号 */
export function maskUrls(line) {
  return String(line).replace(/https?:\/\/[^\s)\]<>"]+/g, '<url>');
}

export function loadDenyTerms(root = process.cwd()) {
  const p = path.join(root, DENY_FILE);
  if (!fs.existsSync(p)) {
    // F-010 failureModes：缺失拒用词清单时用内置规则继续运行，但必须告警而不是静默放行。
    console.warn('privacy-deny.txt 缺失，使用默认规则运行');
    return [];
  }
  return fs
    .readFileSync(p, 'utf8')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .map((l) => l.trim());
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function buildPatterns(denyTerms = []) {
  const patterns = [...BASE_PATTERNS];
  for (const term of denyTerms) {
    patterns.push({ label: `拒用词:${term}`, re: new RegExp(escapeRegExp(term), 'i') });
  }
  return patterns;
}

/** 扫描一段文本；返回 [{ file, line, label, excerpt }] */
export function scanContent(text, options = {}) {
  const file = options.file || '<text>';
  const patterns = options.patterns || buildPatterns(options.denyTerms || []);
  const allowMarker = options.allowMarker || ALLOW_MARKER;
  const hits = [];
  const lines = String(text).split('\n');
  lines.forEach((line, i) => {
    if (allowMarker.test(line)) return;
    const masked = maskUrls(line);
    for (const { label, re, maskUrls: useMasked } of patterns) {
      if (re.test(useMasked ? masked : line)) {
        hits.push({ file, line: i + 1, label, excerpt: line.trim().slice(0, 100) });
      }
    }
  });
  return hits;
}

function walk(dir, files) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(p, files);
    else if (SCAN_EXT.test(entry.name)) files.push(p);
  }
}

/** 扫描目录集合；返回命中列表 */
export function scanPaths(options = {}) {
  const root = options.root || process.cwd();
  const roots = options.roots || DEFAULT_ROOTS;
  const denyTerms = options.denyTerms !== undefined ? options.denyTerms : loadDenyTerms(root);
  const patterns = buildPatterns(denyTerms);
  const hits = [];
  const files = [];
  for (const rel of roots) walk(path.join(root, rel), files);
  for (const file of files.sort()) {
    const text = fs.readFileSync(file, 'utf8');
    const rel = path.relative(root, file);
    hits.push(...scanContent(text, { file: rel, patterns }));
  }
  return { hits, files: files.map((f) => path.relative(root, f)), denyTerms };
}

export function main(argv = process.argv.slice(2), options = {}) {
  const root = options.root || process.cwd();
  // --all 为 npm 脚本显式传入的全量开关；默认行为即全量，因此无需分支。
  const known = new Set(['--all']);
  for (const a of argv) if (!known.has(a)) console.warn(`忽略未知参数: ${a}`);
  const { hits, files, denyTerms } = scanPaths({ root });
  if (hits.length) {
    console.error(
      `privacy-check 命中 ${hits.length} 处（拒用词 ${denyTerms.length} 条，扫描 ${files.length} 文件）：`,
    );
    for (const h of hits.slice(0, 80)) {
      console.error(`${h.file}:${h.line} [${h.label}] ${h.excerpt}`);
    }
    return 1;
  }
  console.log(`privacy-check ok (files=${files.length}, denyTerms=${denyTerms.length})`);
  return 0;
}

const invokedDirectly =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invokedDirectly) {
  try {
    process.exitCode = main();
  } catch (err) {
    console.error(`privacy-check failed: ${err.stack || err.message}`);
    process.exitCode = 1;
  }
}
