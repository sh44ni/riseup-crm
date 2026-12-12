import { ApiError } from './errors';
import { loginRedirect } from '@/lib/authRedirect';
import { isPublicEndpoint, isOnPublicPage } from './publicRoutes';

function getBackendBaseUrl(): string {
  if (import.meta.env.VITE_BACKEND_URL) return import.meta.env.VITE_BACKEND_URL.replace(/\/$/, '');
  if (import.meta.env.VITE_API_BASE_URL && import.meta.env.VITE_API_BASE_URL !== '/api') {
    return import.meta.env.VITE_API_BASE_URL.replace(/\/api\/?$/, '').replace(/\/$/, '');
  }
  if (import.meta.env.VITE_API_URL) return import.meta.env.VITE_API_URL.replace(/\/api\/?$/, '');
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    if (host.includes('staging.riseuprac.com')) {
      return 'https://backend.staging.riseuprac.com';
    }
    if (host.includes('riseuprac.com') || host.includes('vercel.app')) {
      return 'https://backend.riseuprac.com';
    }
  }
  return 'http://localhost:8000';
}

export const API_ORIGIN = getBackendBaseUrl();

const PROXIED_HOSTS = ['localhost', '127.0.0.1', 'crm.riseuprac.com', 'staging.riseuprac.com'];
export const API_BASE = (() => {
  if (typeof window !== 'undefined' && PROXIED_HOSTS.includes(window.location.hostname)) {
    return '/api';
  }
  return `${API_ORIGIN}/api`;
})();

function resolveApiUrl(endpoint: string): string {
  if (endpoint.startsWith('http')) return endpoint;
  const normalized = endpoint.startsWith('/api/')
    ? endpoint.slice(4)
    : endpoint === '/api'
      ? ''
      : endpoint.startsWith('/')
        ? endpoint
        : `/${endpoint}`;
  return `${API_BASE}${normalized}`;
}

// One-time cleanup of legacy tokens from browser localStorage
if (typeof window !== 'undefined') {
  try {
    localStorage.removeItem('crm_auth_token');
    localStorage.removeItem('crm_user');
  } catch {
    // Ignore environments where localStorage is restricted
  }
}

let csrfToken: string | null = null;
let authToken: string | null = null;
let isRedirecting401 = false;

export function getCsrfToken(): string | null {
  if (csrfToken) return csrfToken;
  if (typeof document !== 'undefined') {
    const match = document.cookie.match(/(?:^|;\s*)csrf_token=([^;]+)/);
    if (match) {
      csrfToken = decodeURIComponent(match[1]);
      return csrfToken;
    }
  }
  return null;
}

export function setCsrfToken(token: string | null): void {
  csrfToken = token;
}

function getToken(): string | null {
  return authToken;
}

function setToken(token: string | null): void {
  authToken = token;
  if (token) {
    isRedirecting401 = false;
  } else {
    csrfToken = null;
  }
}

function getAuthHeaders(method: string = 'GET'): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'X-Client-Platform': 'crm-web',
  };
  const upperMethod = method.toUpperCase();
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(upperMethod)) {
    const csrf = getCsrfToken();
    if (csrf) {
      headers['X-CSRF-Token'] = csrf;
    }
  }
  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }
  return headers;
}

function handle401(url: string): void {
  if (isPublicEndpoint(url) || isOnPublicPage()) {
    return;
  }
  setToken(null);
  if (typeof window !== 'undefined' && !isRedirecting401) {
    isRedirecting401 = true;
    if (window.location.pathname !== '/login') {
      window.location.replace(loginRedirect(window.location.pathname, window.location.search, window.location.hash));
    }
  }
}

class ApiHttpClient {
  getToken(): string | null {
    return getToken();
  }

  setToken(token: string | null): void {
    setToken(token);
  }

  getCsrfToken(): string | null {
    return getCsrfToken();
  }

  setCsrfToken(token: string | null): void {
    setCsrfToken(token);
  }

  getAuthHeaders(method: string = 'GET'): Record<string, string> {
    return getAuthHeaders(method);
  }

  async getBlob(endpoint: string, options: RequestInit & { timeoutMs?: number } = {}): Promise<Blob> {
    const { timeoutMs = 60_000, ...fetchOptions } = options;
    const url = resolveApiUrl(endpoint);
    const method = (fetchOptions.method || 'GET').toUpperCase();
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await globalThis.fetch(url, {
        ...fetchOptions,
        signal: fetchOptions.signal ? AbortSignal.any([fetchOptions.signal, controller.signal]) : controller.signal,
        method,
        credentials: 'include',
        headers: {
          ...getAuthHeaders(method),
          ...((fetchOptions.headers as Record<string, string>) || {}),
        },
      });
      if (!res.ok) {
        if (res.status === 401) handle401(url);
        throw ApiError.fromResponse(res.status, await res.json().catch(() => ({})));
      }
      return await res.blob();
    } finally {
      clearTimeout(timeoutId);
    }
  }

  async request<T = unknown>(endpoint: string, options: RequestInit & { timeoutMs?: number } = {}): Promise<T> {
    const { timeoutMs = 12000, ...fetchOptions } = options;
    const url = resolveApiUrl(endpoint);

    const method = (fetchOptions.method || 'GET').toUpperCase();
    const headers: Record<string, string> = {
      ...getAuthHeaders(method),
      ...((fetchOptions.headers as Record<string, string>) || {}),
    };

    let body = fetchOptions.body;
    if (body && typeof body === 'object' && !(body instanceof FormData) && !(body instanceof Blob)) {
      body = JSON.stringify(body);
      headers['Content-Type'] = 'application/json';
    } else if (body instanceof FormData) {
      delete headers['Content-Type'];
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await globalThis.fetch(url, {
        ...fetchOptions,
        body,
        headers,
        credentials: 'include',
        signal: fetchOptions.signal || controller.signal,
      });

      clearTimeout(timeoutId);

      if (res.status === 401 && !isPublicEndpoint(endpoint) && !isOnPublicPage()) {
        handle401(url);
        throw new ApiError({
          status: 401,
          code: 'UNAUTHORIZED',
          message: 'Session expired. Please log in again.',
        });
      }

      let data: unknown = {};
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        data = await res.json().catch(() => ({}));
      } else {
        const text = await res.text().catch(() => '');
        try {
          data = JSON.parse(text);
        } catch {
          data = text;
        }
      }

      if (!res.ok) {
        const requestId = res.headers.get('x-request-id') || undefined;
        throw ApiError.fromResponse(res.status, data, requestId);
      }

      return data as T;
    } catch (err: unknown) {
      clearTimeout(timeoutId);
      if (err && typeof err === 'object' && 'name' in err && err.name === 'AbortError') {
        throw new ApiError({
          status: 408,
          code: 'TIMEOUT',
          message: `Request timed out after ${timeoutMs / 1000}s`,
        });
      }
      throw err;
    }
  }

  async get<T = unknown>(endpoint: string, options?: RequestInit & { timeoutMs?: number }): Promise<T> {
    return this.request<T>(endpoint, { ...options, method: 'GET' });
  }

  async post<T = unknown>(endpoint: string, data?: unknown, options?: RequestInit & { timeoutMs?: number }): Promise<T> {
    return this.request<T>(endpoint, { ...options, method: 'POST', body: data as BodyInit });
  }

  async put<T = unknown>(endpoint: string, data?: unknown, options?: RequestInit & { timeoutMs?: number }): Promise<T> {
    return this.request<T>(endpoint, { ...options, method: 'PUT', body: data as BodyInit });
  }

  async patch<T = unknown>(endpoint: string, data?: unknown, options?: RequestInit & { timeoutMs?: number }): Promise<T> {
    return this.request<T>(endpoint, { ...options, method: 'PATCH', body: data as BodyInit });
  }

  async delete<T = unknown>(endpoint: string, options?: RequestInit & { timeoutMs?: number }): Promise<T> {
    return this.request<T>(endpoint, { ...options, method: 'DELETE' });
  }
}

export const httpClient = new ApiHttpClient();

