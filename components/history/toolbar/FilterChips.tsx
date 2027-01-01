'use client';

import { useHistoryFilters } from '../context/HistoryContext';
import { useClearAll } from '@/hooks/useClearAll';
import { CELL_CHARS, clip } from '@/lib/clip';
import { useAutoAnimate } from '@formkit/auto-animate/react';
import { FunnelX, X } from 'lucide-react';

const chipClass =
  'inline-flex h-8 min-w-0 max-w-full items-center gap-1.5 rounded-full border border-[#8a8a96] bg-[#2c2c34] px-2.5 text-xs font-medium text-[#f4f4f5] hover:border-[#b4b4be] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d4d4d8] max-md:h-11 max-md:shrink-0';

function Chip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <button
      type="button"
      className={chipClass}
      onClick={onRemove}
      aria-label={`Remove ${label}`}
      title={label}
    >
      <span className="min-w-0 truncate">{clip(label, CELL_CHARS)}</span>
      <X className="size-3.5 shrink-0 text-[#e4e4e7]" aria-hidden="true" />
    </button>
  );
}

export default function FilterChips() {
  const { activeFilters, canClear: hasAnythingToClear, applyFilterPatch } = useHistoryFilters();
  const clearAll = useClearAll();
  const [parent] = useAutoAnimate({ duration: 180, easing: 'ease-out' });

  // Announce changes that the result count alone can hide, such as two filters swapping.
  const summary = activeFilters.length
    ? `${activeFilters.length} ${activeFilters.length === 1 ? 'filter' : 'filters'} on`
    : 'No filters on';

  if (!activeFilters.length && !hasAnythingToClear) return <p className="sr-only" aria-live="polite">{summary}</p>;

  return (
    <>
      <p className="sr-only" aria-live="polite">{summary}</p>
      <div
        ref={parent}
        role="group"
        aria-label="Active filters. Different filters combine, so rows must match all of them."
        className="flex flex-wrap items-center gap-2 max-md:flex-nowrap max-md:overflow-x-auto max-md:pb-1"
      >
        {activeFilters.map((filter) => (
          <Chip
            key={filter.id}
            label={filter.label}
            onRemove={() => applyFilterPatch(filter.clear)}
          />
        ))}
        {hasAnythingToClear && (
          <button
            type="button"
            onClick={clearAll}
            title="Clear the search and every filter. Sort and page size stay."
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-[#d4d4d8] underline-offset-2 hover:bg-white/10 hover:text-white hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d4d4d8] max-md:h-11"
          >
            <FunnelX className="size-3.5" aria-hidden="true" />
            Clear all
          </button>
        )}
      </div>
    </>
  );
}
