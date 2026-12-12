import { afterEach, describe, expect, it, vi } from 'vitest';
import { httpClient } from './client';

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('authenticated binary requests', () => {
  it('retains credentials and CSRF for rendered downloads and parses server errors', async () => {
    httpClient.setCsrfToken('synthetic-csrf');
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(
        new Response(JSON.stringify({ detail: 'Complete review before export' }), {
          status: 422,
          headers: { 'content-type': 'application/json' },
        }),
      );
    await expect(
      httpClient.getBlob('/admin/proposal-studio/example/pdf', {
        method: 'POST',
        timeoutMs: 90000,
      }),
    ).rejects.toThrow('Complete review before export');
    const options = fetch.mock.calls[0][1];
    expect(options?.credentials).toBe('include');
    expect(new Headers(options?.headers).get('X-CSRF-Token')).toBe('synthetic-csrf');
    expect(options).not.toHaveProperty('timeoutMs');
    httpClient.setCsrfToken(null);
  });

  it('aborts an unresponsive binary request at its configured deadline', async () => {
    vi.useFakeTimers();
    vi.spyOn(globalThis, 'fetch').mockImplementation(
      (_url, options) =>
        new Promise((_resolve, reject) => {
          options?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Timed out', 'AbortError'));
          });
        }),
    );
    const result = httpClient.getBlob('/admin/proposal-studio/example/pdf', { timeoutMs: 50 });
    const assertion = expect(result).rejects.toMatchObject({ name: 'AbortError' });
    await vi.advanceTimersByTimeAsync(50);
    await assertion;
    expect(vi.getTimerCount()).toBe(0);
  });
});
