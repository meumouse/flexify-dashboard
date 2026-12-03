import { __ } from '@/core/i18n';

/** Validation messages keyed by field, from `data.fields` of a 422 WP_Error. */
export type FieldErrors = Record<string, string>;

/**
 * Error thrown for non-2xx responses, mapped from the WP_Error payload.
 */
export class ApiError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly status: number,
    public readonly fields: FieldErrors = {},
    public readonly data: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/**
 * Answers requests without the network (the appearance preview serves sample data). Returning
 * undefined sends the request to the server; throwing an ApiError fails it.
 */
export type Transport = (method: Method, path: string, body?: unknown) => Promise<{ data: unknown; total?: number; totalPages?: number } | undefined>;

/** Where the account-genius/v1 namespace lives and the REST nonce of the current user. */
export interface ApiConfig {
  restUrl: string;
  nonce: string;
  transport?: Transport;
  /**
   * Get a new nonce when the server refuses this one as expired. A nonce lasts half a day, and a
   * panel that no longer reloads on every click can stay open longer than that. Answer `null` when
   * there is none to get (the session itself ended).
   */
  refreshNonce?: () => Promise<string | null>;
}

/** Fetch options of one request. */
export interface RequestOptions {
  /**
   * `low` for data the user may need later (counters, unread dots): it waits behind the requests a
   * screen needs instead of competing with them. Browsers without fetch priorities ignore it.
   */
  priority?: RequestPriority;
  signal?: AbortSignal;
}

/** A page of a list route, with the totals from X-WP-Total and X-WP-TotalPages. */
export interface Page<T> {
  items: T[];
  total: number;
  totalPages: number;
}

/**
 * Create a client bound to one app's config (the admin and the customer panel print their own).
 *
 * @param config REST root of the namespace and nonce.
 */
export function createApiClient(config: ApiConfig) {
  const base = config.restUrl.replace(/\/?$/, '/');

  async function send<T>(method: Method, path: string, body?: unknown, options: RequestOptions = {}): Promise<{ data: T; response: Response }> {
    const local = config.transport ? await config.transport(method, path, body) : undefined;

    if (local) {
      const headers = { 'X-WP-Total': String(local.total ?? 0), 'X-WP-TotalPages': String(local.totalPages ?? 1) };

      return { data: local.data as T, response: new Response(null, { status: 200, headers }) };
    }

    return fetchJson<T>(method, base + path.replace(/^\//, ''), body, options);
  }

  async function fetchJson<T>(method: Method, url: string, body?: unknown, options: RequestOptions = {}, retried = false): Promise<{ data: T; response: Response }> {
    let response: Response;

    // A FormData body (a file upload) goes as it is: the browser writes the multipart boundary into
    // the Content-Type itself, and setting one by hand would drop it.
    const multipart = body instanceof FormData;

    try {
      response = await fetch(url, {
        method,
        credentials: 'same-origin',
        headers: {
          Accept: 'application/json',
          'X-WP-Nonce': config.nonce,
          ...(body === undefined || multipart ? {} : { 'Content-Type': 'application/json' }),
        },
        body: body === undefined ? undefined : multipart ? body : JSON.stringify(body),
        ...(options.priority ? { priority: options.priority } : {}),
        ...(options.signal ? { signal: options.signal } : {}),
      });
    } catch (reason) {
      // A request the caller aborted keeps its AbortError, so callers can tell it from a network error.
      if (reason instanceof DOMException && reason.name === 'AbortError') {
        throw reason;
      }

      throw new ApiError(__('Could not reach the server. Check your connection and try again.'), 'network_error', 0);
    }

    if (response.status === 204) {
      return { data: undefined as T, response };
    }

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      // The nonce expired with the page still open: one new nonce, one more try, the same request.
      if (!retried && (data as { code?: string } | null)?.code === 'rest_cookie_invalid_nonce' && config.refreshNonce) {
        const nonce = await config.refreshNonce().catch(() => null);

        if (nonce) {
          config.nonce = nonce;

          return fetchJson<T>(method, url, body, options, true);
        }
      }

      throw toApiError(data, response.status);
    }

    return { data: data as T, response };
  }

  /** The ApiError of a failed response, from the WP_Error it carries. */
  function toApiError(data: { message?: string; code?: string; data?: { fields?: FieldErrors } & Record<string, unknown> } | null, status: number): ApiError {
    return new ApiError(
      data?.message ?? __('The request failed.'),
      data?.code ?? 'unknown_error',
      status,
      data?.data?.fields ?? {},
      data?.data && typeof data.data === 'object' ? data.data : {},
    );
  }

  return {
    /** Send a JSON request to a route relative to the namespace, e.g. "customer/orders". */
    async request<T>(method: Method, path: string, body?: unknown, options?: RequestOptions): Promise<T> {
      return (await send<T>(method, path, body, options)).data;
    },

    /**
     * Send a JSON request to a full URL of the same site's REST API (another namespace, e.g. an
     * add-on route a node action names). URLs inside the namespace go through `request()` (preview
     * transport included); other origins are refused, so the nonce never leaves the site.
     */
    async requestUrl<T>(method: Method, url: string, body?: unknown): Promise<T> {
      if (url.startsWith(base)) {
        return (await send<T>(method, url.slice(base.length), body)).data;
      }

      const target = new URL(url, window.location.href);

      if (target.origin !== new URL(base, window.location.href).origin) {
        throw new ApiError(__('The request failed.'), 'invalid_url', 0);
      }

      return (await fetchJson<T>(method, target.href, body)).data;
    },

    /**
     * POST a file to a route relative to the namespace, reporting how much of it has been sent.
     * fetch() cannot tell how far an upload is, so this one request goes through XMLHttpRequest.
     *
     * @param path Route, e.g. "plugin/install".
     * @param body The form with the file.
     * @param onProgress Called with the share sent so far, from 0 to 1.
     */
    upload<T>(path: string, body: FormData, onProgress?: (sent: number) => void): Promise<T> {
      return new Promise<T>((resolve, reject) => {
        const xhr = new XMLHttpRequest();

        xhr.open('POST', base + path.replace(/^\//, ''));
        xhr.withCredentials = true;
        xhr.setRequestHeader('Accept', 'application/json');
        xhr.setRequestHeader('X-WP-Nonce', config.nonce);
        xhr.responseType = 'json';

        xhr.upload.addEventListener('progress', (event) => {
          if (event.lengthComputable && event.total > 0) {
            onProgress?.(event.loaded / event.total);
          }
        });

        xhr.addEventListener('load', () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(xhr.response as T);
          } else {
            reject(toApiError(xhr.response, xhr.status));
          }
        });

        xhr.addEventListener('error', () => reject(new ApiError(__('Could not reach the server. Check your connection and try again.'), 'network_error', 0)));
        xhr.send(body);
      });
    },

    /** GET a paginated list route. */
    async requestPage<T>(path: string): Promise<Page<T>> {
      const { data, response } = await send<T[]>('GET', path);

      return {
        items: Array.isArray(data) ? data : [],
        total: Number(response.headers.get('X-WP-Total') ?? 0),
        totalPages: Math.max(1, Number(response.headers.get('X-WP-TotalPages') ?? 1)),
      };
    },
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;

/**
 * Query string from a params object: empty values are skipped, arrays become key[]=value.
 */
export function query(params: Record<string, unknown>): string {
  const search = new URLSearchParams();

  for (const [key, value] of Object.entries(params)) {
    if (Array.isArray(value)) {
      value.forEach((item) => search.append(`${key}[]`, String(item)));
    } else if (value !== undefined && value !== null && value !== '') {
      search.append(key, String(value));
    }
  }

  const text = search.toString();

  return text ? `?${text}` : '';
}
