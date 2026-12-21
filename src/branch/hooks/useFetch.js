import { useCallback, useEffect, useRef, useState } from 'react';
import { clearApiCache } from '../../utils/httpCache';

// Loads async data with loading / error state, stale-response guard,
// and a reload() trigger. `fn` re-runs whenever `deps` change.
//
// Reference-data sync: when the window regains focus (or the tab
// becomes visible again) the mounted lists silently refetch — at most
// once every 20 seconds per list, cache cleared first so an approved
// parcel type, edited branch or new price appears promptly without
// any polling. A silent refetch never flashes a spinner over data
// already on screen and never replaces it with an error banner.
const FOCUS_REFETCH_MIN_INTERVAL_MS = 20 * 1000;

export function useFetch(fn, deps = []) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const fnRef = useRef(fn);
  const reqIdRef = useRef(0);
  const lastLoadedAtRef = useRef(0);
  const dataRef = useRef(null);
  fnRef.current = fn;
  dataRef.current = data;

  const reload = useCallback(async (options) => {
    const silent = Boolean(options && typeof options === 'object' && options.silent);
    const reqId = ++reqIdRef.current;
    if (!silent) {
      setLoading(true);
      setError(null);
    }
    try {
      const result = await fnRef.current();
      if (reqId === reqIdRef.current) {
        setData(result);
        setError(null);
        lastLoadedAtRef.current = Date.now();
      }
      return result;
    } catch (err) {
      if (reqId === reqIdRef.current && !(silent && dataRef.current)) setError(err);
      throw err;
    } finally {
      if (reqId === reqIdRef.current && !silent) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => {
    reload().catch(() => {});
    return () => { reqIdRef.current += 1; };
  }, [reload]);

  useEffect(() => {
    const revalidate = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (Date.now() - lastLoadedAtRef.current < FOCUS_REFETCH_MIN_INTERVAL_MS) return;
      lastLoadedAtRef.current = Date.now();
      clearApiCache();
      reload({ silent: true }).catch(() => {});
    };
    window.addEventListener('focus', revalidate);
    document.addEventListener('visibilitychange', revalidate);
    return () => {
      window.removeEventListener('focus', revalidate);
      document.removeEventListener('visibilitychange', revalidate);
    };
  }, [reload]);

  return { data, error, loading, reload, setData };
}

// Normalizes a Laravel paginated resource collection response, and
// plain { shipments: [...] } list responses (pickup queue / tracking).
export function pageOf(res) {
  if (!res) return { items: [], meta: null };
  if (Array.isArray(res)) return { items: res, meta: null };
  return { items: res.data || res.shipments || [], meta: res.meta || null };
}
