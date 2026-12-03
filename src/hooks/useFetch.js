import { useCallback, useEffect, useRef, useState } from 'react';

// Loads async data with loading / error state and a reload() trigger.
// `fn` should be a stable-ish function; it re-runs when `deps` change.
export function useFetch(fn, deps = []) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const fnRef = useRef(fn);
  fnRef.current = fn;

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fnRef.current();
      setData(result);
      return result;
    } catch (err) {
      setError(err);
      throw err;
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => { reload().catch(() => {}); }, [reload]);

  return { data, error, loading, reload, setData };
}

// Normalizes a Laravel paginated resource collection response.
export function pageOf(res) {
  if (!res) return { items: [], meta: null };
  return { items: res.data || [], meta: res.meta || null };
}
