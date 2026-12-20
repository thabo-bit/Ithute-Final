const rawBaseUrl = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');

const PLACEHOLDER_API_HOSTS = new Set([
  'your-render-service-name.onrender.com',
  'your-render-service.onrender.com',
  'your-api.onrender.com',
  'your-backend.onrender.com',
  'your-spring-boot-domain.com',
  'example.com',
  'api.example.com',
]);

function isPlaceholderApiHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase();
  return (
    PLACEHOLDER_API_HOSTS.has(host) ||
    host.includes('your-render-service') ||
    host.includes('your-spring-boot')
  );
}

let hasInvalidOverride = false;

function validateApiBaseUrl(url: string): string {
  if (!url) return '';
  try {
    const parsed = new URL(url);
    if (isPlaceholderApiHost(parsed.hostname)) {
      hasInvalidOverride = true;
      console.warn(
        `[API Client] Ignoring placeholder VITE_API_BASE_URL ("${parsed.hostname}"). Using same-origin /api routes instead.`
      );
      return '';
    }
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.origin + parsed.pathname.replace(/\/+$/, '');
    }
  } catch {
    hasInvalidOverride = true;
  }
  console.warn(
    '[API Client] VITE_API_BASE_URL is invalid; falling back to same-origin /api routes.'
  );
  return '';
}

const API_BASE_URL = validateApiBaseUrl(rawBaseUrl);

export function getApiBaseUrl(): string {
  return API_BASE_URL;
}

export function isApiBaseConfigured(): boolean {
  return !hasInvalidOverride;
}

export function getApiMisconfigurationMessage(): string {
  return `VITE_API_BASE_URL is currently set to placeholder "${rawBaseUrl}". Set VITE_API_BASE_URL to your API URL (for example http://localhost:8080 or https://api.yourdomain.com) or leave it unset when proxying /api.`;
}

export function resolveApiUrl(pathOrUrl: string): string {
  if (!pathOrUrl) return API_BASE_URL || '/';
  if (/^https?:\/\//i.test(pathOrUrl)) {
    return pathOrUrl;
  }
  const normalizedPath = pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`;
  return API_BASE_URL ? `${API_BASE_URL}${normalizedPath}` : normalizedPath;
}

export function resolveMediaAssetUrl(url?: string | null): string {
  const clean = (url || '').trim();
  if (!clean) return '';
  if (clean.startsWith('/api/')) {
    return resolveApiUrl(clean);
  }
  return clean;
}

export async function parseApiJson<T>(res: Response, fallbackError: string): Promise<T> {
  const rawText = await res.text();
  if (!rawText && res.ok) {
    return {} as T;
  }
  try {
    return JSON.parse(rawText) as T;
  } catch {
    if (res.status === 413) {
      throw new Error('File exceeds the backend upload size limit.');
    }
    if (res.status === 404 || res.status === 405) {
      throw new Error(
        `${fallbackError} (HTTP ${res.status} — ensure your backend is running and VITE_API_BASE_URL is configured).`
      );
    }
    if (rawText.trim().startsWith('<')) {
      throw new Error(
        `${fallbackError} (HTTP ${res.status}: received HTML instead of JSON. Check your API URL and CORS settings).`
      );
    }
    throw new Error(rawText.trim() || `${fallbackError} (HTTP ${res.status}).`);
  }
}

export function buildRequestHeaders(
  body: BodyInit | null | undefined,
  extraHeaders?: HeadersInit
): Headers {
  const headers = new Headers(extraHeaders);
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;

  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json');
  }
  if (!headers.has('X-Requested-With')) {
    headers.set('X-Requested-With', 'XMLHttpRequest');
  }
  if (isFormData) {
    headers.delete('Content-Type');
  } else if (typeof body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return headers;
}

export async function apiFetch(pathOrUrl: string, init: RequestInit = {}): Promise<Response> {
  const headers = buildRequestHeaders(init.body, init.headers);
  return fetch(resolveApiUrl(pathOrUrl), {
    credentials: 'include',
    ...init,
    headers,
  });
}
