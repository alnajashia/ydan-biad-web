// Small fetch wrapper around the ydan-biad Laravel API.
// - Base URL from VITE_API_BASE_URL (default http://localhost:8000/api)
// - Tokens in localStorage; on 401 it tries POST /auth/refresh once and retries.

const BASE = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api').replace(/\/$/, '');

const LS_ACCESS = 'yb_access_token';
const LS_REFRESH = 'yb_refresh_token';
const LS_USER = 'yb_user';

export class ApiError extends Error {
  constructor(status, message, errors = null, payload = null) {
    super(message);
    this.status = status;
    this.errors = errors; // { field: [messages] } for 422 responses
    this.payload = payload;
  }
}

export const tokenStore = {
  get access() { return localStorage.getItem(LS_ACCESS); },
  get refresh() { return localStorage.getItem(LS_REFRESH); },
  get user() {
    try { return JSON.parse(localStorage.getItem(LS_USER) || 'null'); } catch { return null; }
  },
  save({ access_token, refresh_token, user }) {
    if (access_token) localStorage.setItem(LS_ACCESS, access_token);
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
    throw new ApiError(0, 'تعذر الاتصال بالخادم. تحقق من الشبكة ومن عنوان الـ API.');
  }
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* non-JSON body */ }
  if (!res.ok) {
    const message = json?.message || `خطأ من الخادم (${res.status})`;
    throw new ApiError(res.status, message, json?.errors || null, json);
  }
  return json;
}

async function doRefresh() {
  if (!tokenStore.refresh) throw new ApiError(401, 'انتهت الجلسة');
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
