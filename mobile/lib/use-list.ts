import { useCallback, useEffect, useRef, useState } from "react";

/**
 * fetch-once + pull-to-refresh state for the list screens. Pass a stable
 * reference (e.g. `vehiclesApi.myVehicles`) — inline arrows still work, they
 * are read through a ref so they can't retrigger the effect.
 */
export function useList<T>(load: () => Promise<T[]>) {
  const loader = useRef(load);
  loader.current = load;

  const [data, setData] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setError(null);
    try {
      setData(await loader.current());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load data");
      // Preserve stale data during refresh, but expose the failure to screens.
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchData();
  }, [fetchData]);

  return { data, loading, refreshing, error, onRefresh, reload: fetchData };
}
