// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, createApiClient } from './client';

describe('requestUrl', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sends URLs of its own namespace through request(), preview transport included', async () => {
    const transport = vi.fn().mockResolvedValue({ data: { ok: true } });
    const client = createApiClient({ restUrl: 'https://shop.test/wp-json/account-genius/v1', nonce: 'n', transport });

    await expect(client.requestUrl('POST', 'https://shop.test/wp-json/account-genius/v1/customer/x', { a: 1 })).resolves.toEqual({ ok: true });
    expect(transport).toHaveBeenCalledWith('POST', 'customer/x', { a: 1 });
  });

  it('reaches other namespaces of the same site with the nonce', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ done: true }), { status: 200 }));

    vi.stubGlobal('fetch', fetch);

    const client = createApiClient({ restUrl: `${window.location.origin}/wp-json/account-genius/v1/`, nonce: 'n' });

    await expect(client.requestUrl('POST', `${window.location.origin}/wp-json/my-plugin/v1/redeem`)).resolves.toEqual({ done: true });
    expect(fetch.mock.calls[0][0]).toBe(`${window.location.origin}/wp-json/my-plugin/v1/redeem`);
    expect(fetch.mock.calls[0][1].headers['X-WP-Nonce']).toBe('n');
  });

  it('refuses other origins', async () => {
    const fetch = vi.fn();

    vi.stubGlobal('fetch', fetch);

    const client = createApiClient({ restUrl: `${window.location.origin}/wp-json/account-genius/v1/`, nonce: 'n' });

    await expect(client.requestUrl('POST', 'https://evil.test/wp-json/x/v1/y')).rejects.toBeInstanceOf(ApiError);
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('upload', () => {
  /** A stand-in XMLHttpRequest: it records what was sent and answers when told to. */
  class FakeXhr {
    static last: FakeXhr;
    headers: Record<string, string> = {};
    url = '';
    status = 0;
    response: unknown = null;
    responseType = '';
    withCredentials = false;
    private listeners: Record<string, () => void> = {};
    upload = { listeners: [] as ((event: { lengthComputable: boolean; loaded: number; total: number }) => void)[], addEventListener: (_: string, listener: (event: { lengthComputable: boolean; loaded: number; total: number }) => void) => this.upload.listeners.push(listener) };

    constructor() {
      FakeXhr.last = this;
    }

    open(_method: string, url: string): void {
      this.url = url;
    }

    setRequestHeader(name: string, value: string): void {
      this.headers[name] = value;
    }

    addEventListener(type: string, listener: () => void): void {
      this.listeners[type] = listener;
    }

    send(): void {}

    progress(loaded: number, total: number): void {
      this.upload.listeners.forEach((listener) => listener({ lengthComputable: true, loaded, total }));
    }

    answer(status: number, response: unknown): void {
      this.status = status;
      this.response = response;
      this.listeners.load?.();
    }
  }

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('reports how much has been sent and resolves with the answer', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr);
    const client = createApiClient({ restUrl: 'https://shop.test/wp-json/flexify-dashboard/v1/', nonce: 'n' });
    const progress = vi.fn();
    const done = client.upload<{ ok: boolean }>('plugin/install', new FormData(), progress);

    FakeXhr.last.progress(50, 100);
    FakeXhr.last.answer(200, { ok: true });

    await expect(done).resolves.toEqual({ ok: true });
    expect(progress).toHaveBeenCalledWith(0.5);
    expect(FakeXhr.last.url).toBe('https://shop.test/wp-json/flexify-dashboard/v1/plugin/install');
    expect(FakeXhr.last.headers['X-WP-Nonce']).toBe('n');
  });

  it('fails with the WP_Error the server answers', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr);
    const client = createApiClient({ restUrl: 'https://shop.test/wp-json/flexify-dashboard/v1/', nonce: 'n' });
    const done = client.upload('plugin/install', new FormData());

    FakeXhr.last.answer(400, { code: 'bad_zip', message: 'Invalid file type. Please upload a ZIP file.' });

    await expect(done).rejects.toMatchObject({ code: 'bad_zip', status: 400, message: 'Invalid file type. Please upload a ZIP file.' });
  });
});
