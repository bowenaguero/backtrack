'use client';

import { useEffect } from 'react';
import { hasOpenMenu } from '@/hooks/useDismiss';
import { clearQueryText } from '@/lib/query';
import { useHistoryData, useHistoryFilters, useHistoryPagination } from './context/HistoryContext';

import { useClearAll } from '@/hooks/useClearAll';

export default function ViewerShortcuts() {
  const { totalCount } = useHistoryData();
  const { search, canClear, setSearch } = useHistoryFilters();
  const clearAll = useClearAll();
  const { page, setPage, itemsPerPage } = useHistoryPagination();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target;
      const typing =
        target instanceof HTMLElement &&
        Boolean(target.closest('input, textarea, select, [contenteditable="true"]'));

      if (event.key === '/' && !typing) {
        event.preventDefault();
        document.getElementById('history-search')?.focus();
        return;
      }

      if (event.key === 'Escape') {
        if (hasOpenMenu() || document.querySelector('dialog[open], [role="menu"]')) return;
        if (target instanceof HTMLElement && target.id === 'history-search') {
          setSearch(clearQueryText(search));
          target.blur();
          return;
        }
        if (!typing && canClear) clearAll();
        return;
      }

      if (typing) return;
      const totalPages = Math.max(1, Math.ceil(totalCount / itemsPerPage));
      if (event.key === ']' && page < totalPages) {
        event.preventDefault();
        setPage(page + 1);
      }
      if (event.key === '[' && page > 1) {
        event.preventDefault();
        setPage(page - 1);
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [canClear, clearAll, itemsPerPage, page, search, setPage, setSearch, totalCount]);

  return null;
}
