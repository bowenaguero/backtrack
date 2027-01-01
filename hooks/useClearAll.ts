'use client';

import { useCallback } from 'react';
import { toast } from 'sonner';
import { useHistoryFilters } from '@/components/history/context/HistoryContext';

/** Clear all with a short Undo, so a built-up query is never lost to one tap. */
export function useClearAll() {
  const { clearFilters, restoreSearch } = useHistoryFilters();
  return useCallback(() => {
    const previous = clearFilters();
    toast('All filters cleared', {
      duration: 8000,
      action: { label: 'Undo', onClick: () => restoreSearch(previous) },
    });
  }, [clearFilters, restoreSearch]);
}
