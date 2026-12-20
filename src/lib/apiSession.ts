import { apiFetch, buildRequestHeaders, parseApiJson, resolveApiUrl } from './apiClient';
import type { MaintenanceConfig, UserProfile } from '../types/lms';

export type BackendRole = 'admin' | 'teacher' | 'learner' | 'parent';

export interface BackendSessionInfo {
  uid: string;
  email: string;
  fullName: string;
  role: BackendRole;
  email_verified: boolean;
  authSource: 'spring_boot' | 'php_session' | string;
  expiresAtIso: string;
}

export interface BackendAuthStatus {
  firstRunBootstrapAvailable: boolean;
  envAdminConfigured: boolean;
  authMode?: string;
  jwtAlgorithm: string;
  accessTtlSeconds: number;
  defaultBootstrapEmail: string;
  databaseBacked?: boolean;
  authenticated?: boolean;
  csrfToken?: string;
  session?: BackendSessionInfo | null;
  profile?: UserProfile | null;
  maintenanceConfig?: MaintenanceConfig | null;
}

export interface AuthSessionResponse {
  session: BackendSessionInfo;
  profile?: UserProfile;
  csrfToken?: string;
}

// Strict in-memory backend session metadata & CSRF token (never written to localStorage or sessionStorage)
let memorySession: BackendSessionInfo | null = null;
let memoryCsrfToken: string | null = null;
let refreshInFlight: Promise<BackendSessionInfo | null> | null = null;

type SessionListener = (session: BackendSessionInfo | null) => void;
const listeners = new Set<SessionListener>();

function notifyListeners(): void {
  for (const listener of listeners) {
    listener(memorySession);
  }
}

export function subscribeBackendSession(listener: SessionListener): () => void {
  listeners.add(listener);
  listener(memorySession);
  return () => {
    listeners.delete(listener);
  };
}

export function getBackendSessionInfo(): BackendSessionInfo | null {
  return memorySession;
}

export function getMemoryCsrfToken(): string | null {
  return memoryCsrfToken;
}

function storeSessionResponse(data: Partial<AuthSessionResponse>): BackendSessionInfo {
  if (data.csrfToken) {
    memoryCsrfToken = data.csrfToken;
  }
  if (!data.session) {
    throw new Error('Authentication response did not include session details.');
  }
  memorySession = {
    ...data.session,
    authSource: data.session.authSource || 'spring_boot',
  };
  notifyListeners();
  return memorySession;
}

export function clearMemoryTokens(): void {
  memorySession = null;
  memoryCsrfToken = null;
  notifyListeners();
}

export async function fetchBackendAuthStatus(): Promise<BackendAuthStatus> {
  const res = await apiFetch('/api/auth/status');
  if (!res.ok) {
    throw new Error('Unable to reach authentication service.');
  }
  const status = await parseApiJson<BackendAuthStatus>(
    res,
    'Unable to reach authentication service'
  );
  if (status.csrfToken) {
    memoryCsrfToken = status.csrfToken;
  }
  return status;
}

async function ensureCsrfToken(): Promise<string | null> {
  if (memoryCsrfToken) return memoryCsrfToken;
  try {
    const status = await fetchBackendAuthStatus();
    if (status.csrfToken) {
      memoryCsrfToken = status.csrfToken;
    }
  } catch {
    // Non-blocking fallback
  }
  return memoryCsrfToken;
}

export function hydrateSessionFromStatus(status: BackendAuthStatus): {
  session: BackendSessionInfo;
  profile?: UserProfile;
} | null {
  if (status.csrfToken) {
    memoryCsrfToken = status.csrfToken;
  }
  if (!status.authenticated || !status.session) {
    return null;
  }
  const session = storeSessionResponse({
    session: status.session,
    csrfToken: status.csrfToken,
    profile: status.profile ?? undefined,
  });
  return { session, profile: status.profile ?? undefined };
}

export async function restoreBackendSession(): Promise<{
  session: BackendSessionInfo;
  profile?: UserProfile;
} | null> {
  try {
    const res = await apiFetch('/api/auth/me');
    if (!res.ok) {
      if (res.status === 401) {
        clearMemoryTokens();
      }
      return null;
    }
    const payload = await parseApiJson<Partial<AuthSessionResponse>>(
      res,
      'Unable to restore session'
    );
    if (!payload.session) {
      return null;
    }
    const session = storeSessionResponse(payload);
    return { session, profile: payload.profile };
  } catch {
    return null;
  }
}

export async function loginWithBackend(
  email: string,
  password: string
): Promise<{ session: BackendSessionInfo; profile?: UserProfile }> {
  const cleanEmail = email.trim().toLowerCase();
  const res = await apiFetch('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: cleanEmail, password }),
  });
  const payload = await parseApiJson<Partial<AuthSessionResponse> & { error?: string; message?: string }>(
    res,
    'Sign-in failed'
  );
  if (!res.ok || !payload.session) {
    throw new Error(payload.error || payload.message || 'Invalid email or password.');
  }
  const session = storeSessionResponse(payload);
  return { session, profile: payload.profile };
}

export async function bootstrapBackendAdmin(
  email: string,
  fullName: string,
  password: string
): Promise<{ session: BackendSessionInfo; profile?: UserProfile }> {
  const res = await apiFetch('/api/auth/bootstrap-admin', {
    method: 'POST',
    body: JSON.stringify({
      email: email.trim().toLowerCase(),
      fullName: fullName.trim(),
      password,
    }),
  });
  const payload = await parseApiJson<
    Partial<AuthSessionResponse> & { error?: string; message?: string }
  >(res, 'Unable to initialize administrator account');
  if (!res.ok || !payload.session) {
    throw new Error(
      payload.error || payload.message || 'Unable to initialize administrator account.'
    );
  }
  const session = storeSessionResponse(payload);
  return { session, profile: payload.profile };
}

export async function requestPasswordReset(email: string): Promise<void> {
  const csrf = await ensureCsrfToken();
  const res = await apiFetch('/api/auth/forgot-password', {
    method: 'POST',
    headers: csrf ? { 'X-CSRF-Token': csrf } : undefined,
    body: JSON.stringify({ email: email.trim().toLowerCase() }),
  });
  if (!res.ok) {
    const payload = await parseApiJson<{ error?: string; message?: string }>(
      res,
      'Unable to send password reset request'
    ).catch(() => ({} as { error?: string; message?: string }));
    throw new Error(payload.error || payload.message || 'Unable to send password reset request.');
  }
}

export async function refreshBackendJwt(): Promise<string | null> {
  if (refreshInFlight) {
    const session = await refreshInFlight;
    return session ? memoryCsrfToken || 'active' : null;
  }

  refreshInFlight = (async () => {
    try {
      const csrf = await ensureCsrfToken();
      const res = await apiFetch('/api/auth/refresh-session', {
        method: 'POST',
        headers: csrf ? { 'X-CSRF-Token': csrf } : undefined,
      });
      if (!res.ok) {
        if (res.status === 401) {
          clearMemoryTokens();
        }
        return null;
      }
      const payload = (await res.json()) as Partial<AuthSessionResponse>;
      if (!payload.session) return null;
      return storeSessionResponse(payload);
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  const updated = await refreshInFlight;
  return updated ? memoryCsrfToken || 'active' : null;
}

export async function revokeBackendJwt(): Promise<void> {
  const csrf = memoryCsrfToken || (await ensureCsrfToken());
  clearMemoryTokens();
  try {
    await apiFetch('/api/auth/logout', {
      method: 'POST',
      headers: csrf ? { 'X-CSRF-Token': csrf } : undefined,
    });
  } catch {
    // Best-effort server session termination
  }
}

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const method = (init.method || 'GET').toUpperCase();
  const isMutating = method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE';
  const isFormData = typeof FormData !== 'undefined' && init.body instanceof FormData;

  const buildHeaders = (csrf: string | null) => {
    const headers = buildRequestHeaders(init.body, init.headers);
    if (isMutating && csrf && !headers.has('X-CSRF-Token')) {
      headers.set('X-CSRF-Token', csrf);
    }
    return headers;
  };

  let csrf = isMutating ? await ensureCsrfToken() : memoryCsrfToken;
  const targetUrl = resolveApiUrl(input);

  let res = await fetch(targetUrl, {
    credentials: 'include',
    ...init,
    headers: buildHeaders(csrf),
  });

  // Skip automatic retry on FormData uploads so a streamed/consumed body isn't replayed
  if (!isFormData && isMutating && res.status === 403) {
    const clonedText = await res
      .clone()
      .text()
      .catch(() => '');
    if (clonedText.toLowerCase().includes('csrf')) {
      memoryCsrfToken = null;
      csrf = await ensureCsrfToken();
      if (csrf) {
        res = await fetch(targetUrl, {
          credentials: 'include',
          ...init,
          headers: buildHeaders(csrf),
        });
      }
    }
  }

  return res;
}

export async function fetchCurrentProfile(): Promise<UserProfile | null> {
  const res = await authFetch('/api/auth/me');
  if (!res.ok) return null;
  const data = await parseApiJson<Partial<AuthSessionResponse> & Partial<UserProfile>>(
    res,
    'Unable to load user profile'
  );
  if (data.csrfToken) {
    memoryCsrfToken = data.csrfToken;
  }
  if (data.session) {
    storeSessionResponse(data);
  }
  return data.profile || (data.uid ? (data as UserProfile) : null);
}

export async function changeOwnPassword(
  newPassword: string,
  currentPassword?: string
): Promise<void> {
  const res = await authFetch('/api/auth/change-password', {
    method: 'POST',
    body: JSON.stringify({
      newPassword,
      ...(currentPassword ? { currentPassword } : {}),
    }),
  });
  const payload = await parseApiJson<{ error?: string; message?: string; csrfToken?: string }>(
    res,
    'Failed to update password'
  ).catch(() => ({} as { error?: string; message?: string; csrfToken?: string }));
  if (payload.csrfToken) {
    memoryCsrfToken = payload.csrfToken;
  }
  if (!res.ok) {
    throw new Error(payload.error || payload.message || 'Failed to update password.');
  }
}
