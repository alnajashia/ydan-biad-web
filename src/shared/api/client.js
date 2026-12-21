// Small fetch wrapper around the ydan-biad Laravel API.
// Shared by the admin, branch and warehouse surfaces (WEB-004): this is
// the single implementation; src/api/client.js, src/branch/api/client.js
// and src/warehouse/api/client.js only re-export from here, so token,
// refresh, idempotency, suspension and cache state are one instance.
// - Base URL from VITE_API_BASE_URL (default https://ydanbiad-gdlziw.cranl.net/api)
// - Tokens in localStorage; on 401 it tries POST /auth/refresh once and retries.
// - Error messages are localized at this boundary (see utils/apiErrors):
//   Arabic UI never receives raw English errors; backend Arabic is kept
//   as-is and known English errors are mapped to Arabic.
import {
  ACCOUNT_SUSPENDED_EVENT, API_ERROR_MESSAGES, BRANCH_NOT_ASSIGNED_EVENT,
  currentUiLang, isAccountSuspendedError, isBranchNotAssignedError,
  localizeApiMessage, localizeFieldErrors, markAccountSuspendedNotice,
  markBranchNotAssignedNotice, parseRetryAfterSeconds, retryAfterSecondsOf,
} from '../../utils/apiErrors';

import {
  clearApiCache, getCacheEntry, getCachedResponse, getInFlightGet,
  invalidateReferenceCache, setCachedResponse, setInFlightGet,
  touchCachedResponse, ttlForGetPath,
} from '../../utils/httpCache';

const BASE = (import.meta.env.VITE_API_BASE_URL || 'https://ydanbiad-gdlziw.cranl.net/api').replace(/\/$/, '');

const LS_ACCESS = 'yb_access_token';
const LS_REFRESH = 'yb_refresh_token';
const LS_USER = 'yb_user';

export class ApiError extends Error {
  constructor(status, message, errors = null, payload = null, code = null,
    retryAfterSeconds = null) {
    super(message);
    this.status = status;
    this.errors = errors; // { field: [messages] } for 422 responses
    this.payload = payload;
    this.code = code; // backend machine code when provided (code/error_code)
    // 429 wait, in seconds, when the server stated one (Retry-After
    // header, X-RateLimit-Reset, or retry_after_seconds in the body).
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

// How long a 429 asks the user to wait, from every place the backend
// states it: body retry_after_seconds, the Retry-After header (seconds
// or an HTTP date), or Laravel's X-RateLimit-Reset epoch timestamp.
function retryAfterFromResponse(res, json) {
  const fromBody = retryAfterSecondsOf({ payload: json });
  if (fromBody) return fromBody;
  const header = parseRetryAfterSeconds(res.headers?.get?.('Retry-After'));
  if (header) return header;
  const reset = Number(res.headers?.get?.('X-RateLimit-Reset'));
  if (Number.isFinite(reset) && reset > 0) {
    // Epoch seconds (Laravel) — tolerate epoch milliseconds too.
    const resetMs = reset > 1e12 ? reset : reset * 1000;
    const seconds = Math.ceil((resetMs - Date.now()) / 1000);
    if (seconds > 0) return seconds;
  }
  return null;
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
    clearApiCache();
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

// Mid-session branch-assignment loss (staff except admin): same
// session teardown as suspension, but the login page shows the
// backend's own plain message («حسابك غير مرتبط بفرع…») exactly.
function handleBranchNotAssigned(message) {
  if (suspendedSessionHandled) return;
  suspendedSessionHandled = true;
  tokenStore.clear();
  markBranchNotAssignedNotice(message);
  window.dispatchEvent(new CustomEvent(BRANCH_NOT_ASSIGNED_EVENT));
  if (window.location.hash !== '#/login') window.location.hash = '#/login';
}

// Reference-data version the backend may stamp on a response body
// (version / etag / reference_version, top level or under data/meta).
function versionOfBody(json) {
  if (!json || typeof json !== 'object') return null;
  for (const holder of [json, json.data, json.meta]) {
    if (!holder || typeof holder !== 'object' || Array.isArray(holder)) continue;
    for (const key of ['etag', 'reference_version', 'version']) {
      const value = holder[key];
      if (typeof value === 'string' && value) return value;
      if (typeof value === 'number') return String(value);
    }
  }
  return null;
}

async function rawRequest(path, options = {}) {
  const { data } = await rawRequestWithMeta(path, options);
  return data;
}

async function rawRequestWithMeta(path, { method = 'GET', body, form, auth = true, idempotencyKey, ifNoneMatch } = {}) {
  const headers = { Accept: 'application/json' };
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
  if (ifNoneMatch) headers['If-None-Match'] = ifNoneMatch;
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
  const etag = res.headers?.get?.('ETag') || null;
  // ETag/version revalidation: the cached body is still current.
  if (res.status === 304) return { data: null, etag, version: null, notModified: true };
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* non-JSON body */ }
  if (!res.ok) {
    const lang = currentUiLang();
    const code = typeof json?.code === 'string' ? json.code
      : typeof json?.error_code === 'string' ? json.error_code
        : typeof json?.error === 'string' ? json.error : null;
    const retryAfterSeconds = retryAfterFromResponse(res, json);
    const message = localizeApiMessage(json?.message || '', lang, {
      status: res.status,
      code,
      errors: json?.errors,
      retryAfterSeconds,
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
      isBranchNotAssignedError({
        status: res.status, code, message: json?.message, errors: json?.errors,
      })
    ) {
      // `message` here is already localized with the backend's Arabic
      // branch-assignment wording preserved exactly.
      handleBranchNotAssigned(message);
      throw new ApiError(
        res.status, message, null, json,
        code || 'branch_not_assigned',
      );
    }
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
      res.status, message,
      localizeFieldErrors(json?.errors, lang, { retryAfterSeconds }), json, code,
      retryAfterSeconds,
    );
  }
  return { data: json, etag, version: versionOfBody(json), notModified: false };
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

// Double-submit guard: an identical mutating request (same method, path
// and body) that is already in flight is never sent twice — the second
// caller awaits the first request's result instead. This covers rapid
// double clicks / repeated Enter presses that land before React has
// re-rendered the button as disabled. The entry is cleared as soon as
// the request settles, so a deliberate retry after success or error
// always goes through.
const inFlightMutations = new Map();

function mutationKey(path, options) {
  const method = (options.method || 'GET').toUpperCase();
  if (method === 'GET' || method === 'HEAD') return null;
  let bodyKey = '';
  if (options.form) {
    // FormData cannot be stringified; key on field names/values and file
    // identity (name+size+type) so a double submit of the same form
    // matches while a different upload does not.
    const parts = [];
    for (const [name, value] of options.form.entries()) {
      parts.push(value instanceof File
        ? `${name}=file:${value.name}:${value.size}:${value.type}`
        : `${name}=${value}`);
    }
    bodyKey = parts.join('&');
  } else if (options.body !== undefined) {
    try { bodyKey = JSON.stringify(options.body); } catch { bodyKey = String(options.body); }
  }
  return `${method} ${path} ${bodyKey}`;
}

// Creation POSTs protected by the backend `idempotent` middleware
// (EnsureIdempotency): the client sends one Idempotency-Key (UUID)
// per form submission and reuses it ONLY when retrying that same
// submission. Here a submission is identified by method+path+body:
// the first attempt mints a UUID, a retry with the identical payload
// (double click that escaped the button guard, network timeout where
// the server may already have created the record, 409-while-processing
// retry) reuses it so the backend replays the first response instead
// of creating a duplicate, editing the payload mints a fresh key
// (reusing a key with a different payload is a backend 409), and a
// successful creation clears the key so a later legitimate identical
// creation (e.g. a second identical shipment) gets a fresh UUID.
// Callers may pass an explicit `idempotencyKey` to override.
const CREATION_POST_PATHS = new Set([
  '/register',
  '/users',
  '/jobs',
  '/admin/parcel-types',
  '/branches',
  '/cities',
  '/districts',
  '/prices',
  '/vehicles',
  '/admin/vehicle-types',
  '/employees',
  '/branch-manager/employees',
  '/branch-manager/employees/existing',
  '/admin/employees/with-account',
  '/holidays',
  '/working-days',
  '/trips',
  '/employee/shipments',
  '/customers',
  '/parcel-types/request',
  '/addresses',
  '/shipments',
]);

function isCreationPost(path, options) {
  if ((options.method || 'GET').toUpperCase() !== 'POST') return false;
  const clean = path.split('?')[0];
  return CREATION_POST_PATHS.has(clean) || /^\/trips\/\d+\/shipments$/.test(clean);
}

function newUuid() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

// submission identity (mutationKey) -> Idempotency-Key UUID, kept
// across failed attempts of that submission, cleared on success.
const submissionKeys = new Map();

export function api(path, options = {}) {
  const method = (options.method || 'GET').toUpperCase();

  // Fast path for GET requests: in-memory TTL cache + in-flight deduplication
  if (method === 'GET' && !options.noCache) {
    const authScope = options.auth === false ? 'pub' : (tokenStore.access ? tokenStore.access.slice(-12) : 'anon');
    const getKey = `${authScope}:${path}`;
    const cached = getCachedResponse(getKey);
    if (cached !== undefined) return Promise.resolve(cached);
    const pending = getInFlightGet(getKey);
    if (pending) return pending;

    // Stale entry with an ETag/version: revalidate conditionally; a
    // 304 refreshes the stored body instead of downloading it again.
    const stale = getCacheEntry(getKey);
    const validator = stale?.etag || (stale?.version ? `"${stale.version}"` : null);
    const getPromise = apiOnceWithMeta(path, validator ? { ...options, ifNoneMatch: validator } : options)
      .then(({ data, etag, version, notModified }) => {
        if (notModified && stale) {
          return touchCachedResponse(getKey, ttlForGetPath(path)) ?? stale.value;
        }
        setCachedResponse(getKey, data, ttlForGetPath(path), { etag, version, path });
        return data;
      });
    setInFlightGet(getKey, getPromise);
    return getPromise;
  }

  const key = mutationKey(path, options);
  if (key && inFlightMutations.has(key)) return inFlightMutations.get(key);
  let effective = options;
  let submissionId = null;
  let submissionKey = null;
  if (options.idempotencyKey) {
    effective = options;
  } else if (key && isCreationPost(path, options)) {
    submissionId = key;
    submissionKey = submissionKeys.get(key) || newUuid();
    submissionKeys.set(key, submissionKey);
    effective = { ...options, idempotencyKey: submissionKey };
  }
  const promise = apiOnce(path, effective);
  if (method !== 'GET' && method !== 'HEAD' && !path.startsWith('/uploads/presign')) {
    // Any save invalidates cached lists at once — reference data
    // (branches, prices, parcel types) included — so the next read
    // anywhere in the console is fresh from the server.
    promise.then(() => { invalidateReferenceCache(); clearApiCache(); }, () => {});
  }
  if (submissionId) {
    // Success ends the submission: the next identical form is a new
    // creation and must mint a fresh key. Errors keep the key so the
    // retry of this submission reuses it.
    promise.then(() => {
      if (submissionKeys.get(submissionId) === submissionKey) {
        submissionKeys.delete(submissionId);
      }
    }, () => {});
  }
  if (key) {
    inFlightMutations.set(key, promise);
    const clear = () => {
      if (inFlightMutations.get(key) === promise) inFlightMutations.delete(key);
    };
    promise.then(clear, clear);
  }
  return promise;
}

async function apiOnceWithMeta(path, options = {}) {
  try {
    return await rawRequestWithMeta(path, options);
  } catch (err) {
    if (err instanceof ApiError && err.status === 401 && tokenStore.refresh && !options._retried) {
      try {
        await doRefresh();
      } catch {
        tokenStore.clear();
        if (window.location.hash !== '#/login') window.location.hash = '#/login';
        throw err;
      }
      return rawRequestWithMeta(path, { ...options, _retried: true });
    }
    throw err;
  }
}

async function apiOnce(path, options = {}) {
  const { data } = await apiOnceWithMeta(path, options);
  return data;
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

export { BASE as API_BASE, clearApiCache, invalidateReferenceCache };
