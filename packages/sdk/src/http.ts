export class FasoHackApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'FasoHackApiError';
  }
}

export interface ClientConfig {
  baseUrl: string;
  getLocale?: () => 'fr' | 'en';
}

const NO_REFRESH_PATHS = ['/auth/login', '/auth/refresh', '/auth/2fa/verify', '/auth/2fa/enable', '/auth/register'];

export class HttpTransport {
  private refreshPromise: Promise<boolean> | null = null;

  constructor(private readonly config: ClientConfig) {}

  async request<T>(path: string, init: RequestInit & { idempotencyKey?: string } = {}, allowRefresh = true): Promise<T> {
    const locale = this.config.getLocale ? this.config.getLocale() : 'fr';
    const headers = new Headers(init.headers);
    if (!headers.has('Content-Type') && !(init.body instanceof FormData)) {
      headers.set('Content-Type', 'application/json');
    }
    headers.set('Accept-Language', locale);
    if (init.idempotencyKey && !headers.has('Idempotency-Key')) {
      headers.set('Idempotency-Key', init.idempotencyKey);
    }

    const response = await fetch(`${this.config.baseUrl}${path}`, {
      ...init,
      headers,
      credentials: 'include',
    });

    if (
      response.status === 401 &&
      allowRefresh &&
      !NO_REFRESH_PATHS.some((prefix) => path.startsWith(prefix))
    ) {
      const refreshed = await this.tryRefreshSession();
      if (refreshed) {
        return this.request<T>(path, init, false);
      }
    }

    if (response.status === 429) {
      throw new FasoHackApiError(429, 'Trop de requêtes. Veuillez patienter avant de réessayer.');
    }

    const text = await response.text();
    const parsed = this.tryParseJson(text);

    if (!response.ok) {
      const msg = this.extractErrorMessage(parsed, response.status);
      throw new FasoHackApiError(response.status, msg, parsed);
    }

    return parsed as T;
  }

  async requestText(path: string, init: RequestInit = {}): Promise<string> {
    const locale = this.config.getLocale ? this.config.getLocale() : 'fr';
    const response = await fetch(`${this.config.baseUrl}${path}`, {
      ...init,
      headers: {
        'Accept-Language': locale,
        ...(init.headers ?? {}),
      },
      credentials: 'include',
    });
    if (!response.ok) {
      throw new FasoHackApiError(response.status, `Erreur HTTP ${response.status}`);
    }
    return response.text();
  }

  async requestBlob(path: string, init: RequestInit = {}): Promise<Blob> {
    const locale = this.config.getLocale ? this.config.getLocale() : 'fr';
    const response = await fetch(`${this.config.baseUrl}${path}`, {
      ...init,
      headers: {
        'Accept-Language': locale,
        ...(init.headers ?? {}),
      },
      credentials: 'include',
    });
    if (!response.ok) {
      throw new FasoHackApiError(response.status, `Erreur HTTP ${response.status}`);
    }
    return response.blob();
  }

  private async tryRefreshSession(): Promise<boolean> {
    if (!this.refreshPromise) {
      this.refreshPromise = fetch(`${this.config.baseUrl}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
      })
        .then((res) => res.ok)
        .catch(() => false)
        .finally(() => {
          this.refreshPromise = null;
        });
    }
    return this.refreshPromise;
  }

  private tryParseJson(text: string): unknown {
    if (!text) return null;
    try {
      return JSON.parse(text) as unknown;
    } catch {
      return text;
    }
  }

  private extractErrorMessage(payload: unknown, status: number): string {
    if (payload && typeof payload === 'object' && 'message' in payload) {
      const msg = (payload as { message: unknown }).message;
      if (Array.isArray(msg) && typeof msg[0] === 'string') return msg[0];
      if (typeof msg === 'string') return msg;
    }
    return `Erreur serveur (${status})`;
  }
}
