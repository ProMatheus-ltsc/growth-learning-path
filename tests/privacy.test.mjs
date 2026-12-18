import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, it, expect, vi } from 'vitest';
import { loadDenyTerms, scanContent } from '../scripts/privacy-check.mjs';

describe('privacy-check: 金额与标记', () => {
  it('“本金 10 万元”没有标记时命中', () => {
    const hits = scanContent('本金 10 万元，年化 4%', { file: 'fixture.md' });
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.some((h) => h.label === '金额')).toBe(true);
    expect(hits[0].line).toBe(1);
  });

  it('同一行带 privacy-allow 标记时通过（教学算例）', () => {
    const hits = scanContent('本金 10 万元，年化 4% <!-- privacy-allow：教学算例 -->', {
      file: 'fixture.md',
    });
    expect(hits).toEqual([]);
  });

  it('标记只跳过本行，不跳过其他行', () => {
    const text = ['本金 10 万元 <!-- privacy-allow -->', '另一行写 30 万元'].join('\n');
    const hits = scanContent(text, { file: 'fixture.md' });
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every((h) => h.line === 2)).toBe(true);
  });
});

describe('privacy-check: 拒用词清单缺失', () => {
  const roots = [];

  afterEach(() => {
    vi.restoreAllMocks();
    for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true });
  });

  it('缺失时 console.warn 告警并返回空拒用词（仍按默认规则运行）', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'glp-privacy-'));
    roots.push(root);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(loadDenyTerms(root)).toEqual([]);
    expect(warn).toHaveBeenCalledWith('privacy-deny.txt 缺失，使用默认规则运行');
  });
});

describe('privacy-check: 联系方式', () => {
  it('手机号命中', () => {
    const hits = scanContent('联系方式：13800000000', { file: 'fixture.md' });
    expect(hits.some((h) => h.label === '手机号')).toBe(true);
  });

  it('邮箱命中', () => {
    const hits = scanContent('邮箱 someone@example.com', { file: 'fixture.md' });
    expect(hits.some((h) => h.label === '邮箱')).toBe(true);
  });

  it('公司专名命中（大小写不敏感）', () => {
    const hits = scanContent('以前在 lazada 做过项目', {
      file: 'fixture.md',
      denyTerms: ['Lazada'],
    });
    expect(hits.some((h) => h.label.startsWith('拒用词:'))).toBe(true);
  });

  it('中性教学文本不命中', () => {
    const hits = scanContent('加分句 = 具体事实 + 影响 + 明确请求。', { file: 'fixture.md' });
    expect(hits).toEqual([]);
  });
});
