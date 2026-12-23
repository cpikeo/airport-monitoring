import { useCallback, useState } from 'react';

export type ViewMode = 'list' | 'card';

export function resolveSortAndPaginate<T>(params: {
  data: T[];
  sortDir: 'asc' | 'desc' | null;
  sortGetter?: (row: T) => string | number;
  page: number;
  pageSize: number;
}): {
  sortedData: T[];
  pagedData: T[];
  totalPages: number;
  safePage: number;
  rangeStart: number;
  rangeEnd: number;
} {
  const { data, sortDir, sortGetter, page, pageSize } = params;
  const sortedData =
    sortDir && sortGetter
      ? [...data].sort((a, b) => {
          const av = sortGetter(a);
          const bv = sortGetter(b);
          if (av < bv) return sortDir === 'asc' ? -1 : 1;
          if (av > bv) return sortDir === 'asc' ? 1 : -1;
          return 0;
        })
      : data;

  const totalPages = Math.max(1, Math.ceil(sortedData.length / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const pagedData = sortedData.slice(startIndex, startIndex + pageSize);
  const rangeStart = sortedData.length === 0 ? 0 : startIndex + 1;
  const rangeEnd = Math.min(startIndex + pageSize, sortedData.length);

  return {
    sortedData,
    pagedData,
    totalPages,
    safePage,
    rangeStart,
    rangeEnd,
  };
}

export function useViewMode(pageKey: string, defaultMode: ViewMode = 'list'): [ViewMode, (mode: ViewMode) => void] {
  const storageKey = `baoshan_view_mode_${pageKey}`;
  const [mode, setModeState] = useState<ViewMode>(() => {
    try {
      const stored = localStorage.getItem(storageKey);
      if (stored === 'list' || stored === 'card') {
        return stored;
      }
    } catch {
      // Ignore storage access errors
    }
    return defaultMode;
  });

  const setMode = useCallback(
    (next: ViewMode) => {
      setModeState(next);
      try {
        localStorage.setItem(storageKey, next);
      } catch {
        // Ignore storage write errors
      }
    },
    [storageKey]
  );

  return [mode, setMode];
}
