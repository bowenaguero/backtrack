'use client';

import { closeDialog, useDialogMotion } from '@/lib/dialog-motion';
import { type ReactNode, memo, useCallback, useMemo, useRef, useState } from 'react';
import { useDismiss } from '@/hooks/useDismiss';
import {
  useHistoryData,
  useHistoryFilters,
  useHistoryPagination,
} from '../context/HistoryContext';
import { Button } from '../../ui/button';
import { CloseButton } from '@/components/ui/close-button';
import { Eye, RotateCcw, SlidersHorizontal } from 'lucide-react';
import EventTypeFilter from './EventTypeFilter';
import type { ControlSize } from './Segmented';
import NotesFilter from './NotesFilter';
import SeenOnceSwitch from './SeenOnceSwitch';
import { TimeChecksFilter } from '../timechecks';
import VisitSourceFilter, { hasOtherSources } from './VisitSourceFilter';
import { useClearAll } from '@/hooks/useClearAll';
import { useVisitSources } from '@/hooks/useVisitSources';

const SHEET_ID = 'mobile-filters';

export const menuTriggerClass =
  'inline-flex h-11 items-center gap-1.5 rounded-md px-2 text-sm text-[#d4d4d8] hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d4d4d8] md:h-9';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-medium text-[#f4f4f5]">{title}</h3>
      {children}
    </section>
  );
}

function VisitSourceSection() {
  const summary = useVisitSources();
  if (!hasOtherSources(summary)) return null;
  return (
    <Section title="Visit source">
      <VisitSourceFilter summary={summary} />
    </Section>
  );
}

function FilterBadge({ count }: { count: number }) {
  if (!count) return null;
  return (
    <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#3f3f4a] px-1.5 text-xs tabular-nums text-white">
      {count}
    </span>
  );
}

// The badge counts the filters set in this menu, read from the same list the chips use.
function useActiveFilterCount() {
  const { activeFilters } = useHistoryFilters();
  return activeFilters.filter((filter) => filter.menu).length;
}

const FilterBy = memo(function FilterBy({ variant = 'desktop' }: { variant?: 'desktop' | 'mobile' | 'sheet' }) {
  const { eventTypes, totalCount } = useHistoryData();
  const {
    filteredEventTypes,
    setFilteredEventTypes,
    canClear,
  } = useHistoryFilters();
  const clearAll = useClearAll();
  const { setPage } = useHistoryPagination();
  const [open, setOpen] = useState(false);
  const dialogRef = useRef(null);
  useDialogMotion(dialogRef);
  const selectedTypes = useMemo(
    () => filteredEventTypes.value || [],
    [filteredEventTypes],
  );
  const activeCount = useActiveFilterCount();

  const root = useDismiss(open, () => setOpen(false));

  const handleToggle = useCallback(
    (eventType: string) => {
      const next = selectedTypes.includes(eventType)
        ? selectedTypes.filter((type) => type !== eventType)
        : [...selectedTypes, eventType];
      setFilteredEventTypes({ value: next });
      setPage(1);
    },
    [selectedTypes, setFilteredEventTypes, setPage],
  );

  if (variant === 'mobile') {
    return (
      <button
        type="button"
        className={`${menuTriggerClass} md:hidden`}
        onClick={() => {
          const dialog = document.getElementById(SHEET_ID);
          if (!dialog || !(dialog instanceof HTMLDialogElement)) return;
          if (dialog.open) closeDialog(dialog);
          else dialog.showModal();
        }}
      >
        <SlidersHorizontal className="size-4" aria-hidden="true" />
        <span className="max-sm:sr-only">Filters</span>
        <FilterBadge count={activeCount} />
      </button>
    );
  }

  if (variant === 'sheet') {
    return (
      <dialog
        id={SHEET_ID}
        ref={dialogRef}
        aria-label="Filters"
        className="bottom-sheet filter-sheet"
        onClick={(event) => {
          if (event.target === event.currentTarget) closeDialog(event.currentTarget);
        }}
      >
        <div className="sheet-header">
          <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#8a8a96]" aria-hidden="true" />
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-medium text-[#f4f4f5]">Filters</h2>
              <FilterBadge count={activeCount} />
            </div>
            <div className="flex items-center">
              <Button
                type="button"
                variant="ghost"
                onClick={clearAll}
                disabled={!canClear}
                title="Clear the search and every filter. Sort and page size stay."
                className="h-11 px-2 text-[#f4f4f5] hover:bg-white/10 disabled:text-[#8a8a96]"
              >
                <RotateCcw className="size-4" aria-hidden="true" />
                Clear all
              </Button>
              <CloseButton
                label="Close filters"
                onClick={() => closeDialog(document.getElementById(SHEET_ID) as HTMLDialogElement)}
              />
            </div>
          </div>
        </div>
        <div className="sheet-body">
          <FilterSections
            eventTypes={eventTypes}
            selectedTypes={selectedTypes}
            onToggle={handleToggle}
            size="touch"
          />
        </div>
        <div className="sheet-footer">
          <Button
            type="button"
            className="h-11 w-full bg-[#f4f4f5] text-[#16161a] hover:bg-white"
            onClick={() => closeDialog(document.getElementById(SHEET_ID) as HTMLDialogElement)}
          >
            <Eye className="size-4" aria-hidden="true" />
            {`Show ${totalCount.toLocaleString()} ${totalCount === 1 ? 'result' : 'results'}`}
          </Button>
        </div>
      </dialog>
    );
  }

  return (
    <div ref={root} className="relative hidden md:block">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="history-filters"
        onClick={() => setOpen((value) => !value)}
        className={menuTriggerClass}
      >
        <SlidersHorizontal className="size-4" aria-hidden="true" />
        Filters
        <FilterBadge count={activeCount} />
      </button>
      {open && (
        <div
          id="history-filters"
          className="absolute right-0 top-full z-40 mt-1 w-72 rounded-md border border-white/15 bg-[#16161a] p-3 shadow-xl"
        >
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-medium text-gray-100">Filters</h2>
            <CloseButton label="Close filters" onClick={() => setOpen(false)} />
          </div>
          <FilterSections
            eventTypes={eventTypes}
            selectedTypes={selectedTypes}
            onToggle={handleToggle}
            size="compact"
          />
        </div>
      )}
    </div>
  );
});

function FilterSections({
  eventTypes,
  selectedTypes,
  onToggle,
  size,
}: {
  eventTypes: string[];
  selectedTypes: string[];
  onToggle: (type: string) => void;
  size: ControlSize;
}) {
  return (
    <div className="flex flex-col gap-4">
      <Section title="Event type">
        <EventTypeFilter
          eventTypes={eventTypes}
          selectedTypes={selectedTypes}
          onToggle={onToggle}
          size={size}
        />
      </Section>
      <Section title="Rare hosts">
        <SeenOnceSwitch />
      </Section>
      <Section title="Notes">
        <NotesFilter size={size} />
      </Section>
      <VisitSourceSection />
      <Section title="Timestamp warnings">
        <TimeChecksFilter />
      </Section>
    </div>
  );
}

export default FilterBy;
