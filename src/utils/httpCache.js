// Shared in-memory GET response cache + in-flight request deduplication.
// - Reference endpoints (cities, districts, branches, parcel-types, jobs,
//   permissions catalog) stay fresh for 30 seconds: page switches stay
//   instant, while an approved parcel type / edited branch / new price
//   shows up promptly on the next page entry instead of minutes later.
// - Dynamic GET endpoints stay fresh for 20 seconds -> instant back/forward
//   navigation without redundant spinners.
// - Any mutating request (POST/PUT/PATCH/DELETE) or logout clears the cache
//   immediately so users never see stale data after saving changes.
// - Window focus revalidation (useFetch) clears the cache and refetches
//   the mounted lists, throttled — no polling.
// - ETag / reference-version: when the backend sends an ETag header or a
//   version field, it is stored with the entry; the next revalidation
//   sends If-None-Match and a 304 refreshes the entry without a body.

const LONG_TTL_MS = 30 * 1000;     // 30 seconds (reference data)
const SHORT_TTL_MS = 20 * 1000;    // 20 seconds
const MAX_ENTRIES = 150;

const LONG_TTL_PATTERNS = [
  /^\/cities(\?|$)/,
  /^\/districts(\?|$)/,
  /^\/branches(\?|$)/,
  /^\/parcel-types(\?|$)/,
  /^\/admin\/parcel-types(\?|$)/,
  /^\/jobs(\?|$)/,
  /^\/admin\/vehicle-types(\?|$)/,
  /^\/admin\/permissions(\?|$)/,
  /^\/customer\/reference\//,
];

const REFERENCE_PATTERNS = [
  ...LONG_TTL_PATTERNS,
  /^\/prices(\?|$)/,
  /^\/admin\/parcel-types\/requests(\?|$)/,
];

const cache = new Map();       // key -> { value, expiresAt, etag, version, path }
const inFlightGets = new Map(); // key -> Promise

export function ttlForGetPath(path) {
  for (const re of LONG_TTL_PATTERNS) {
    if (re.test(path)) return LONG_TTL_MS;
  }
  return SHORT_TTL_MS;
}

export function isReferencePath(path) {
  return REFERENCE_PATTERNS.some((re) => re.test(path || ''));
}

export function getCachedResponse(key) {
  const entry = cache.get(key);
  if (!entry) return undefined;
  if (Date.now() > entry.expiresAt) return undefined;
  return entry.value;
}

// The stored entry even when stale, for ETag/version revalidation.
export function getCacheEntry(key) {
  return cache.get(key) || null;
}

export function setCachedResponse(key, value, ttlMs, meta = {}) {
  if (cache.size >= MAX_ENTRIES && !cache.has(key)) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) cache.delete(oldestKey);
  }
  cache.set(key, {
    value,
    expiresAt: Date.now() + ttlMs,
    etag: meta.etag || null,
    version: meta.version ?? null,
    path: meta.path || null,
  });
}

// A 304 answer: the stored body is still current, just extend its life.
export function touchCachedResponse(key, ttlMs) {
  const entry = cache.get(key);
  if (!entry) return undefined;
  entry.expiresAt = Date.now() + ttlMs;
  return entry.value;
}

export function getInFlightGet(key) {
  return inFlightGets.get(key);
}

export function setInFlightGet(key, promise) {
  inFlightGets.set(key, promise);
  const cleanup = () => {
    if (inFlightGets.get(key) === promise) inFlightGets.delete(key);
  };
  promise.then(cleanup, cleanup);
}

// Drop only reference-data entries (branches, prices, parcel types,
// cities/districts, jobs, permissions catalog) so the next read of
// each refetches from the server. Called after reference mutations
// and on window-focus revalidation.
export function invalidateReferenceCache() {
  for (const [key, entry] of cache.entries()) {
    if (entry.path && isReferencePath(entry.path)) cache.delete(key);
  }
}

export function clearApiCache() {
  cache.clear();
  inFlightGets.clear();
}
