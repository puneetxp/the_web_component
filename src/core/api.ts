/**
 * Calls the host app's own backend with the logged-in user's session: the cookie, plus the
 * session header when the app keeps one in localStorage (intaxing: X-Session-Id = session_id).
 * No API key ever reaches the browser; the backend adds whatever key it needs.
 */
export class TheApi {
  constructor(
    private base: string,
    private sessionStorageKey = 'session_id',
    private sessionHeader = 'X-Session-Id',
  ) {}

  private headers(json = true): Record<string, string> {
    const h: Record<string, string> = { accept: 'application/json' };
    if (json) h['content-type'] = 'application/json';
    try {
      const s = localStorage.getItem(this.sessionStorageKey);
      if (s) h[this.sessionHeader] = s;
    } catch { /* storage blocked: the cookie alone is used */ }
    return h;
  }

  url(path: string): string {
    return this.base.replace(/\/+$/, '') + path;
  }

  async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await fetch(this.url(path), {
      method,
      credentials: 'include',
      headers: this.headers(true),
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return this.parseResponse<T>(res);
  }

  async postForm<T>(path: string, form: FormData): Promise<T> {
    const res = await fetch(this.url(path), {
      method: 'POST',
      credentials: 'include',
      headers: this.headers(false),
      body: form,
    });
    return this.parseResponse<T>(res);
  }

  private async parseResponse<T>(res: Response): Promise<T> {
    const text = await res.text();
    let data: any = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch { /* not JSON */ }
    if (!res.ok || (data && data.success === false)) {
      const msg = (data && (data.message || data.error)) || text.replace(/<[^>]+>/g, ' ').trim().slice(0, 200) ||
        `HTTP ${res.status}`;
      const err = new Error(msg) as Error & { data?: any; status?: number };
      err.data = data;
      err.status = res.status;
      throw err;
    }
    return data as T;
  }

  get<T>(path: string) {
    return this.request<T>('GET', path);
  }

  post<T>(path: string, body: unknown) {
    return this.request<T>('POST', path, body);
  }

  put<T>(path: string, body: unknown) {
    return this.request<T>('PUT', path, body);
  }

  patch<T>(path: string, body: unknown) {
    return this.request<T>('PATCH', path, body);
  }

  delete<T>(path: string) {
    return this.request<T>('DELETE', path);
  }
}
