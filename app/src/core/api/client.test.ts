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

describe('an expired nonce', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const expired = () => new Response(JSON.stringify({ code: 'rest_cookie_invalid_nonce', message: 'Cookie check failed' }), { status: 403 });
  const nonceOf = (call: unknown[]) => (call[1] as { headers: Record<string, string> }).headers['X-WP-Nonce'];

  it('is renewed once and the request sent again, the same', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(expired()).mockResolvedValueOnce(new Response(JSON.stringify({ saved: true }), { status: 200 }));
    const refreshNonce = vi.fn().mockResolvedValue('fresh');

    vi.stubGlobal('fetch', fetch);

    const client = createApiClient({ restUrl: 'https://shop.test/wp-json/wp/v2/', nonce: 'old', refreshNonce });

    await expect(client.request('POST', 'posts/3', { title: 'x' })).resolves.toEqual({ saved: true });
    expect(refreshNonce).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls.map(nonceOf)).toEqual(['old', 'fresh']);
    expect(fetch.mock.calls[1][1].body).toBe(fetch.mock.calls[0][1].body);
  });

  it('fails as before when there is no new nonce, or the new one is refused too', async () => {
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => expired()));

    const signedOut = createApiClient({ restUrl: 'https://shop.test/wp-json/wp/v2/', nonce: 'old', refreshNonce: async () => null });
    const stillRefused = createApiClient({ restUrl: 'https://shop.test/wp-json/wp/v2/', nonce: 'old', refreshNonce: async () => 'fresh' });

    await expect(signedOut.request('GET', 'posts')).rejects.toMatchObject({ code: 'rest_cookie_invalid_nonce' });
    await expect(stillRefused.request('GET', 'posts')).rejects.toBeInstanceOf(ApiError);
    expect(vi.mocked(globalThis.fetch)).toHaveBeenCalledTimes(3);
  });
});
