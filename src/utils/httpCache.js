// Shared in-memory GET response cache + in-flight request deduplication.
// - Reference endpoints (cities, districts, branches, parcel-types, jobs,
//   permissions catalog) stay fresh for 5 minutes -> instant 0ms page switches.
// - Dynamic GET endpoints stay fresh for 20 seconds -> instant back/forward
//   navigation without redundant spinners.
// - Any mutating request (POST/PUT/PATCH/DELETE) or logout clears the cache
//   immediately so users never see stale data after saving changes.

const LONG_TTL_MS = 5 * 60 * 1000; // 5 minutes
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

const cache = new Map();       // key -> { value, expiresAt }
const inFlightGets = new Map(); // key -> Promise

export function ttlForGetPath(path) {
  for (const re of LONG_TTL_PATTERNS) {
    if (re.test(path)) return LONG_TTL_MS;
  }
  return SHORT_TTL_MS;
}

export function getCachedResponse(key) {
  const entry = cache.get(key);
  if (!entry) return undefined;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return undefined;
  }
  return entry.value;
}

export function setCachedResponse(key, value, ttlMs) {
  if (cache.size >= MAX_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) cache.delete(oldestKey);
  }
  cache.set(key, { value, expiresAt: Date.now() + ttlMs });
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

export function clearApiCache() {
  cache.clear();
  inFlightGets.clear();
}
