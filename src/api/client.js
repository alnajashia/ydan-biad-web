// Small fetch wrapper around the ydan-biad Laravel API.
// - Base URL from VITE_API_BASE_URL (default http://localhost:8000/api)
// - Tokens in localStorage; on 401 it tries POST /auth/refresh once and retries.
// - Error messages are localized at this boundary (see utils/apiErrors):
//   Arabic UI never receives raw English errors; backend Arabic is kept
//   as-is and known English errors are mapped to Arabic.
import {
  ACCOUNT_SUSPENDED_EVENT, API_ERROR_MESSAGES, currentUiLang,
  isAccountSuspendedError, localizeApiMessage, localizeFieldErrors,
  markAccountSuspendedNotice,
} from '../utils/apiErrors';

const BASE = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api').replace(/\/$/, '');

const LS_ACCESS = 'yb_access_token';
const LS_REFRESH = 'yb_refresh_token';
const LS_USER = 'yb_user';

export class ApiError extends Error {
  constructor(status, message, errors = null, payload = null, code = null) {
    super(message);
    this.status = status;
    this.errors = errors; // { field: [messages] } for 422 responses
    this.payload = payload;
    this.code = code; // backend machine code when provided (code/error_code)
  }
}

// Set once a mid-session suspension has been handled, so parallel failing
// requests do not repeat the clear/redirect; reset when a new session is
// saved (login or token refresh).
let suspendedSessionHandled = false;

export const tokenStore = {
  get access() { return localStorage.getItem(LS_ACCESS); },
  get refresh() { return localStorage.getItem(LS_REFRESH); },
  get user() {
    try { return JSON.parse(localStorage.getItem(LS_USER) || 'null'); } catch { return null; }
  },
  save({ access_token, refresh_token, user }) {
    if (access_token) {
      localStorage.setItem(LS_ACCESS, access_token);
      suspendedSessionHandled = false;
    }
    if (refresh_token) localStorage.setItem(LS_REFRESH, refresh_token);
    if (user) localStorage.setItem(LS_USER, JSON.stringify(user));
  },
  clear() {
    localStorage.removeItem(LS_ACCESS);
    localStorage.removeItem(LS_REFRESH);
    localStorage.removeItem(LS_USER);
  },
};

let refreshing = null;

// Mid-session suspension: clear tokens/user immediately, leave a notice
// for the login page («تم إيقاف حسابك»), notify AuthContext so its user
// state drops (the shell would otherwise bounce #/login back home), and
// redirect to the login page.
function handleAccountSuspended() {
  if (suspendedSessionHandled) return;
  suspendedSessionHandled = true;
  tokenStore.clear();
  markAccountSuspendedNotice();
  window.dispatchEvent(new CustomEvent(ACCOUNT_SUSPENDED_EVENT));
  if (window.location.hash !== '#/login') window.location.hash = '#/login';
}

async function rawRequest(path, { method = 'GET', body, form, auth = true } = {}) {
  const headers = { Accept: 'application/json' };
  if (auth && tokenStore.access) headers.Authorization = `Bearer ${tokenStore.access}`;
  let payload;
  if (form) {
    payload = form; // FormData — browser sets the multipart content type
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch(`${BASE}${path}`, { method, headers, body: payload });
  } catch {
    const lang = currentUiLang();
    throw new ApiError(0, API_ERROR_MESSAGES[lang].network, null, null, 'network_error');
  }
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* non-JSON body */ }
  if (!res.ok) {
    const lang = currentUiLang();
    const code = typeof json?.code === 'string' ? json.code
      : typeof json?.error_code === 'string' ? json.error_code
        : typeof json?.error === 'string' ? json.error : null;
    const message = localizeApiMessage(json?.message || '', lang, {
      status: res.status,
      code,
      fallback: res.status >= 500
        ? API_ERROR_MESSAGES[lang].server
        : API_ERROR_MESSAGES[lang].generic,
    });
    // Any mid-session request (not the login attempt itself, whose
    // suspended message is presented on the login form) that reports the
    // signed-in account suspended/not active ends the session at once.
    const hasSession = Boolean(tokenStore.access || tokenStore.refresh || tokenStore.user);
    if (
      path !== '/login' && hasSession &&
      isAccountSuspendedError({
        status: res.status, code, message: json?.message, errors: json?.errors,
      })
    ) {
      handleAccountSuspended();
      throw new ApiError(
        res.status, API_ERROR_MESSAGES[lang].suspendedSession, null, json,
        code || 'account_suspended',
      );
    }
    throw new ApiError(
      res.status, message, localizeFieldErrors(json?.errors, lang), json, code,
    );
  }
  return json;
}

async function doRefresh() {
  if (!tokenStore.refresh) {
    throw new ApiError(401, API_ERROR_MESSAGES[currentUiLang()].sessionExpired);
  }
  if (!refreshing) {
    refreshing = rawRequest('/auth/refresh', {
      method: 'POST',
      body: { refresh_token: tokenStore.refresh },
      auth: false,
    }).then((data) => { tokenStore.save(data); return data; })
      .finally(() => { refreshing = null; });
  }
  return refreshing;
}

export async function api(path, options = {}) {
  try {
    return await rawRequest(path, options);
  } catch (err) {
    if (err instanceof ApiError && err.status === 401 && tokenStore.refresh && !options._retried) {
      try {
        await doRefresh();
      } catch {
        tokenStore.clear();
        if (window.location.hash !== '#/login') window.location.hash = '#/login';
        throw err;
      }
      return rawRequest(path, { ...options, _retried: true });
    }
    throw err;
  }
}

export function qs(params = {}) {
  const clean = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '');
  if (!clean.length) return '';
  return '?' + new URLSearchParams(clean).toString();
}

// Identity images are stored on the Laravel `public` disk as paths like
// `identity/abc.jpg` and served under /storage. The API returns the raw
// stored path, so build a browser URL from the API origin (the base URL
// minus its trailing /api). Absolute URLs pass through untouched.
export function imageUrl(path) {
  if (!path) return null;
  if (/^https?:\/\//i.test(path) || path.startsWith('/')) return path;
  const origin = BASE.replace(/\/api$/, '');
  return `${origin}/storage/${path.replace(/^\//, '')}`;
}

export { BASE as API_BASE };
