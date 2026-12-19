import { useCallback, useEffect, useRef, useState } from 'react';

// Loads async data with loading / error state, stale-response guard,
// and a reload() trigger. `fn` re-runs whenever `deps` change.
export function useFetch(fn, deps = []) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const fnRef = useRef(fn);
  const reqIdRef = useRef(0);
  fnRef.current = fn;

  const reload = useCallback(async () => {
    const reqId = ++reqIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const result = await fnRef.current();
      if (reqId === reqIdRef.current) setData(result);
      return result;
    } catch (err) {
      if (reqId === reqIdRef.current) setError(err);
      throw err;
    } finally {
      if (reqId === reqIdRef.current) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => {
    reload().catch(() => {});
    return () => { reqIdRef.current += 1; };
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
