import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { getReports, getReportsOverview } from '../../services/adminApi';

const DEFAULTS = { sort: 'created_at', order: 'desc', page: 1, pageSize: 10 };
const POLL_MS = 60_000;

const splitList = (v) => (v ? v.split(',').filter(Boolean) : []);
const int = (v, fallback) => {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : fallback;
};

/**
 * Runs `fetcher(params, signal)` whenever `key` or `tick` changes. Keeps the previous result
 * while the next one loads; `loading` is derived (no setState inside the effect body).
 */
function useRequest(fetcher, key, tick) {
  const requestId = tick.number + '|' + key;
  const [state, setState] = useState({ id: null, data: null, error: null });

  useEffect(() => {
    const controller = new AbortController();
    fetcher({ ...JSON.parse(key), fresh: tick.force || undefined }, controller.signal)
      .then((data) => setState({ id: requestId, data, error: null }))
      .catch((error) => {
        if (error?.name === 'AbortError') return;
        setState((s) => ({ id: requestId, data: s.data, error }));
      });
    return () => controller.abort();
  }, [fetcher, key, requestId, tick.force]);

  return { data: state.data, error: state.error, loading: state.id !== requestId };
}

/** Filters live in the URL so views are shareable and survive refresh / back-forward. */
export function useReports() {
  const [searchParams, setSearchParams] = useSearchParams();

  const filters = useMemo(
    () => ({
      outstanding: searchParams.get('outstanding') === 'true',
      q: searchParams.get('q') || '',
      status: splitList(searchParams.get('status')),
      targetType: splitList(searchParams.get('target_type')),
      reportType: splitList(searchParams.get('report_type')),
      from: searchParams.get('from') || '',
      to: searchParams.get('to') || '',
      sort: searchParams.get('sort') || DEFAULTS.sort,
      order: searchParams.get('order') || DEFAULTS.order,
      page: int(searchParams.get('page'), DEFAULTS.page),
      pageSize: int(searchParams.get('pageSize'), DEFAULTS.pageSize),
    }),
    [searchParams],
  );

  // Params that change what is *in* the result set (overview ignores sort/paging).
  const filterQuery = useMemo(
    () => ({
      outstanding: filters.outstanding || undefined,
      q: filters.q,
      status: filters.status,
      target_type: filters.targetType,
      report_type: filters.reportType,
      from: filters.from,
      to: filters.to,
    }),
    [filters],
  );
  const filterKey = JSON.stringify(filterQuery);
  const listKey = JSON.stringify({
    ...filterQuery,
    sort: filters.sort,
    order: filters.order,
    page: filters.page,
    pageSize: filters.pageSize,
  });

  const [refreshTick, setRefreshTick] = useState({ number: 0, force: false });
  const list = useRequest(getReports, listKey, refreshTick);
  const overview = useRequest(getReportsOverview, filterKey, refreshTick);

  // Silent background refresh while the tab is visible.
  useEffect(() => {
    const id = setInterval(() => {
      if (!document.hidden) setRefreshTick((t) => ({ number: t.number + 1, force: false }));
    }, POLL_MS);
    return () => clearInterval(id);
  }, []);

  const updateFilters = useCallback(
    (patch, { replace = false, keepPage = false } = {}) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          const set = (key, value, fallback) => {
            const empty = value === undefined || value === null || value === '' || (Array.isArray(value) && !value.length);
            if (empty || value === fallback) next.delete(key);
            else next.set(key, Array.isArray(value) ? value.join(',') : String(value));
          };
          if ('outstanding' in patch) set('outstanding', patch.outstanding || undefined);
          if ('status' in patch && patch.status.some(s => !['pending', 'under_review'].includes(s))) next.delete('outstanding');
          if ('q' in patch) set('q', patch.q);
          if ('status' in patch) set('status', patch.status);
          if ('targetType' in patch) set('target_type', patch.targetType);
          if ('reportType' in patch) set('report_type', patch.reportType);
          if ('from' in patch) set('from', patch.from);
          if ('to' in patch) set('to', patch.to);
          if ('sort' in patch) set('sort', patch.sort, DEFAULTS.sort);
          if ('order' in patch) set('order', patch.order, DEFAULTS.order);
          if ('pageSize' in patch) set('pageSize', patch.pageSize, DEFAULTS.pageSize);
          if ('page' in patch) set('page', patch.page, DEFAULTS.page);
          else if (!keepPage) next.delete('page');
          return next;
        },
        { replace },
      );
    },
    [setSearchParams],
  );

  const clearFilters = useCallback(() => {
    setSearchParams((prev) => {
      const next = new URLSearchParams();
      // Keep sort/page-size preferences, drop every filter.
      for (const key of ['sort', 'order', 'pageSize']) if (prev.get(key)) next.set(key, prev.get(key));
      return next;
    });
  }, [setSearchParams]);

  const activeFilterCount =
    (filters.outstanding ? 1 : 0) +
    (filters.q ? 1 : 0) +
    filters.status.length +
    filters.targetType.length +
    filters.reportType.length +
    (filters.from ? 1 : 0) +
    (filters.to ? 1 : 0);

  const refresh = useCallback(() => setRefreshTick((t) => ({ number: t.number + 1, force: true })), []);

  return {
    filters,
    filterQuery,
    activeFilterCount,
    updateFilters,
    clearFilters,
    list,
    overview,
    refresh,
    refreshing: list.loading || overview.loading,
  };
}
