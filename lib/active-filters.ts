import { DEFAULT_RANGE_FILTERS, type RangeFilters } from '../config/filters';
import { markLabel } from './annotations';
import { parseQuery, clauseLabel, removeClause } from './query';
import { formatWindow } from './timeline';
import { TIME_FLAG_INFO, type TimeFlagKind } from './time-sanity';
import type { TimeZoneMode } from './types';
import { SOURCE_LABELS, type SourceKind } from './visit-source';
import type { ViewState } from './view-state';

/**
 * One thing that is narrowing the list. Chips, the Filters badge, Clear all and the
 * "anything to clear?" checks all read this one list, so a new filter shows up everywhere
 * once it is added here.
 *
 * `clear` is a patch for the view state that turns just this filter off.
 * `menu` marks the filters that are set from the Filters menu (the badge counts those).
 */
export interface ActiveFilter {
  id: string;
  label: string;
  clear: Partial<ViewState>;
  menu: boolean;
}

export interface ActiveFilterContext {
  iocTotal: number;
  timeZone: TimeZoneMode;
}

const RANGE_LABELS: Record<keyof RangeFilters, string> = {
  url_count: 'Visits to the URL',
  domain_count: 'Visits to the host',
  domain_unique_urls: 'Pages on the host',
  apex_domain_count: 'Visits to the apex',
  apex_domain_unique_urls: 'Pages on the apex',
  apex_domain_unique_subdomains: 'Subdomains on the apex',
};

const SPAN_LABELS: Record<string, string> = {
  '24h': 'Last 24 hours',
  '7d': 'Last 7 days',
  '30d': 'Last 30 days',
};

function rangeText(min: number | null, max: number | null) {
  if (min != null && max != null) return `${min}–${max}`;
  return min != null ? `${min} or more` : `${max} or fewer`;
}

export function emptyRanges(): RangeFilters {
  return Object.fromEntries(
    Object.keys(DEFAULT_RANGE_FILTERS).map((key) => [key, { min: null, max: null }]),
  ) as RangeFilters;
}

/** Everything Clear all turns off. Sort and page size are preferences, not filters, so they stay. */
export function clearAllPatch(): Partial<ViewState> {
  return {
    q: '',
    types: [],
    from: null,
    to: null,
    span: null,
    win: null,
    seen: null,
    ioc: false,
    mark: '',
    odd: '',
    src: '',
    prof: '',
    ranges: emptyRanges(),
    page: 1,
  };
}

export function deriveActiveFilters(view: ViewState, context: ActiveFilterContext): ActiveFilter[] {
  const list: ActiveFilter[] = [];
  const { clauses } = parseQuery(view.q);

  clauses.forEach((clause, index) => {
    list.push({
      id: `q:${index}:${clause.negate ? '-' : ''}${clause.field}:${clause.value}`,
      label: clauseLabel(clause),
      clear: { q: removeClause(view.q, index) },
      menu: false,
    });
  });

  if (view.win) {
    list.push({
      id: 'win',
      label: `Time ${formatWindow(view.win.start, view.win.end, context.timeZone)}`,
      clear: { win: null, from: null, to: null, span: null },
      menu: false,
    });
  } else if (view.span && SPAN_LABELS[view.span]) {
    list.push({
      id: 'dates',
      label: SPAN_LABELS[view.span],
      clear: { span: null, from: null, to: null },
      menu: false,
    });
  } else if (view.from || view.to) {
    const from = view.from || view.to;
    const to = view.to || view.from;
    list.push({
      id: 'dates',
      label: from === to ? `Date ${from}` : `Dates ${from} – ${to}`,
      clear: { span: null, from: null, to: null },
      menu: false,
    });
  }

  if (view.types.length) {
    list.push({ id: 'types', label: `Type: ${view.types.join(', ')}`, clear: { types: [] }, menu: true });
  }
  if (view.seen != null) {
    list.push({
      id: 'seen',
      label: `Hosts seen ${view.seen} ${view.seen === 1 ? 'time' : 'times'} or fewer`,
      clear: { seen: null },
      menu: true,
    });
  }
  if (view.mark) list.push({ id: 'mark', label: markLabel(view.mark), clear: { mark: '' }, menu: true });
  if (view.src) {
    const names = view.src.split(',').map((kind) => SOURCE_LABELS[kind as SourceKind] ?? kind);
    list.push({ id: 'src', label: `Visit source: ${names.join(', ')}`, clear: { src: '' }, menu: true });
  }
  if (view.odd) {
    const label =
      view.odd === 'any'
        ? 'Any timestamp warning'
        : view.odd
            .split(',')
            .map((kind) => TIME_FLAG_INFO[kind as TimeFlagKind]?.label ?? kind)
            .join(', ');
    list.push({ id: 'odd', label, clear: { odd: '' }, menu: true });
  }
  if (view.ioc && context.iocTotal > 0) {
    list.push({ id: 'ioc', label: 'IOC matches only', clear: { ioc: false }, menu: false });
  }

  // Count ranges have no control any more, but old links and saved investigations can still carry them.
  for (const key of Object.keys(RANGE_LABELS) as (keyof RangeFilters)[]) {
    const range = view.ranges?.[key];
    if (!range || (range.min == null && range.max == null)) continue;
    list.push({
      id: `rf:${key}`,
      label: `${RANGE_LABELS[key]}: ${rangeText(range.min, range.max)}`,
      clear: { ranges: { ...view.ranges, [key]: { min: null, max: null } } },
      menu: false,
    });
  }

  return list;
}

/** True when Clear all would change something, including search text and a profile pick. */
export function hasAnythingToClear(view: ViewState, filters: ActiveFilter[]) {
  return filters.length > 0 || Boolean(parseQuery(view.q).text) || Boolean(view.prof) || view.ioc;
}
