import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearJsonCache, fetchJson } from '../src/storage';

const BASE = 'http://localhost/base/';

function jsonResponse(body: unknown, ok = true, status = 200): Response {
  return { ok, status, json: async () => body } as unknown as Response;
}

beforeEach(() => {
  clearJsonCache();
  vi.stubGlobal('document', { baseURI: BASE });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  clearJsonCache();
});

describe('storage: 内容 JSON 内存缓存（F-002）', () => {
  it('同一路径重复调用只 fetch 一次，返回同一个 Promise', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ value: 1 }));
    vi.stubGlobal('fetch', fetchMock);

    const first = fetchJson<{ value: number }>('content/growth/communication/c1/meta.json');
    const second = fetchJson<{ value: number }>('content/growth/communication/c1/meta.json');

    expect(second).toBe(first);
    await expect(first).resolves.toEqual({ value: 1 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(
      'http://localhost/base/content/growth/communication/c1/meta.json',
    );
  });

  it('不同路径分别请求', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({}));
    vi.stubGlobal('fetch', fetchMock);

    await fetchJson('content/a.json');
    await fetchJson('content/b.json');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('clearJsonCache 后重新请求', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({}));
    vi.stubGlobal('fetch', fetchMock);

    await fetchJson('content/a.json');
    clearJsonCache();
    await fetchJson('content/a.json');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('HTTP 失败抛出含 URL 与状态的错误，且不缓存失败结果', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({}, false, 404));
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchJson('content/missing.json')).rejects.toThrow(
      /请求失败 .*content\/missing\.json: HTTP 404/,
    );
    await expect(fetchJson('content/missing.json')).rejects.toThrow(/HTTP 404/);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('网络异常与解析失败都带路径信息', async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error('network down'))
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => {
          throw new Error('invalid json');
        },
      } as unknown as Response);
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchJson('content/a.json')).rejects.toThrow(/请求失败 .*network down/);
    await expect(fetchJson('content/a.json')).rejects.toThrow(/响应解析失败 .*invalid json/);
  });
});
