import type { ProfileInfo } from './profile/info';
import type { ProfileMeta } from './profiles';
import type { LooseRow } from './types';

export interface EventTypeCount {
  type: string;
  count: number;
}

export interface UploadedFile {
  name: string;
  size?: number | null;
  modified?: number | null;
  kind?: string | null;
  browser?: string | null;
  total?: number;
  note?: string;
  /** Digest of the bytes that were parsed, so a finding can be tied back to its file. */
  sha256?: string;
}

export interface RowsSummary {
  total: number;
  browser: string | null;
  eventTypes: EventTypeCount[];
  earliest: number | null;
  latest: number | null;
}

export type StoredSummary = Partial<RowsSummary> & {
  fileName?: string | null;
  profile?: ProfileInfo;
  files?: UploadedFile[];
  // Set once a second profile is added. Row profile codes index into this list.
  profiles?: ProfileMeta[];
  stamp?: string;
  /** When the files were read into this browser. */
  importedAt?: number;
};

export type SummaryRecord = StoredSummary & { id: string };

const TYPE_PLURALS: Record<string, string> = {
  visit: 'visits',
  download: 'downloads',
  search: 'searches',
  bookmark: 'bookmarks',
  autofill: 'autofills',
  keyword: 'keywords',
  form: 'form entries',
  setting: 'settings',
};

export function typeNoun(type: unknown, count: number) {
  const word = String(type || 'row').toLowerCase();
  if (count === 1) return word === 'form' ? 'form entry' : word;
  return TYPE_PLURALS[word] || `${word}s`;
}

// Saved items a profile holds, as opposed to things that happened while browsing.
const SAVED_TYPES = ['Login', 'Extension', 'Cookie', 'Form', 'Autofill', 'Bookmark', 'Setting'];
const ACTIVITY_ORDER = ['Download', 'Visit', 'Search', 'Typed', 'Keyword'];

// Splits the type counts so the headline never adds settings and cookies to visits.
export function splitCounts(eventTypes?: EventTypeCount[] | null) {
  const rank = (order: string[], type: string) => (order.indexOf(type) + 1 || order.length + 1);
  const all = eventTypes || [];
  const pick = (saved: boolean, order: string[]) =>
    all
      .filter(({ type }) => SAVED_TYPES.includes(type) === saved)
      .sort((a, b) => rank(order, a.type) - rank(order, b.type));
  const activity = pick(false, ACTIVITY_ORDER);
  const saved = pick(true, SAVED_TYPES);
  const sum = (list: EventTypeCount[]) => list.reduce((total, { count }) => total + count, 0);
  return { activity, saved, activityTotal: sum(activity), savedTotal: sum(saved) };
}

// "26 history events and 25 other records": what is open, without summing unlike things.
export function describeCounts(summary?: { total?: number; eventTypes?: EventTypeCount[] } | null) {
  const { activityTotal, savedTotal } = splitCounts(summary?.eventTypes);
  const total = summary?.total ?? 0;
  const count = (n: number, one: string, many: string) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
  const parts = [
    activityTotal > 0 && count(activityTotal, 'history event', 'history events'),
    savedTotal > 0 && count(savedTotal, 'other record', 'other records'),
  ].filter(Boolean);
  return parts.length ? parts.join(' and ') : count(total, 'record', 'records');
}

export function guessBrowserLabel(fileName: unknown) {
  const name = String(fileName || '').toLowerCase();
  if (name.endsWith('places.sqlite')) return 'Firefox';
  if (name.endsWith('history.db')) return 'Safari';
  if (name === 'history') return 'Chromium';
  return null;
}

const SIZE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB'];

export function formatFileSize(bytes: unknown) {
  let value = Math.max(0, Number(bytes) || 0);
  let unit = 0;
  while (value >= 1024 && unit < SIZE_UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const digits = value < 10 && unit > 0 ? 1 : 0;
  return `${new Intl.NumberFormat(undefined, { maximumFractionDigits: digits }).format(value)}\u00A0${SIZE_UNITS[unit]}`;
}

export function stageLabel(stage: string) {
  switch (stage) {
    case 'reading':
      return 'Reading the file…';
    case 'restoring':
      return 'Restoring the saved history…';
    case 'init':
      return 'Starting the database…';
    case 'counting':
    case 'collecting':
      return 'Reading history…';
    case 'stats':
    case 'streaming':
    case 'processing':
      return 'Preparing results…';
    default:
      return 'Working…';
  }
}

export function summarizeRows(rows?: LooseRow[] | null): RowsSummary {
  const types = new Map<string, number>();
  const browsers = new Map<string, number>();
  let earliest = Infinity;
  let latest = -Infinity;

  for (const row of rows || []) {
    const type = row?.eventType || 'Visit';
    types.set(type, (types.get(type) || 0) + 1);
    if (row?.browser) {
      browsers.set(row.browser, (browsers.get(row.browser) || 0) + 1);
    }
    if (typeof row?.visitTime === 'number' && Number.isFinite(row.visitTime)) {
      if (row.visitTime < earliest) earliest = row.visitTime;
      if (row.visitTime > latest) latest = row.visitTime;
    }
  }

  let browser: string | null = null;
  let best = 0;
  for (const [name, count] of browsers) {
    if (count > best) {
      browser = name;
      best = count;
    }
  }

  const eventTypes = [...types.entries()]
    .map(([type, count]) => ({ type, count }))
    .sort((a, b) => b.count - a.count);

  return {
    total: rows?.length || 0,
    browser,
    eventTypes,
    earliest: Number.isFinite(earliest) ? earliest : null,
    latest: Number.isFinite(latest) ? latest : null,
  };
}

export function formatTypeCounts(eventTypes?: EventTypeCount[] | null) {
  if (!eventTypes?.length) return '';
  return eventTypes
    .map(({ type, count }) => `${new Intl.NumberFormat().format(count)} ${typeNoun(type, count)}`)
    .join(', ');
}

export function formatVisitRange(earliest?: number | null, latest?: number | null, zone?: 'utc' | 'local') {
  if (earliest == null || latest == null) return null;
  const fmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: zone === 'utc' ? 'UTC' : undefined });
  const start = fmt.format(new Date(earliest));
  const end = fmt.format(new Date(latest));
  return start === end ? start : `${start} – ${end}`;
}

const SOURCE_KINDS: Record<string, string> = {
  Login: 'Saved logins',
  Cookie: 'Cookies',
  Form: 'Form history',
  Extension: 'Extensions',
  Bookmark: 'Bookmarks',
  Setting: 'Preferences',
};

export function describeFile({
  name,
  size,
  modified,
  summary,
}: {
  name: string;
  size?: number | null;
  modified?: number | null;
  summary?: StoredSummary | null;
}) {
  const types = (summary?.eventTypes || []).map(({ type }) => type);
  const kind = (types.length === 1 && SOURCE_KINDS[types[0]]) || 'History';
  return {
    name,
    size: size ?? null,
    ...(modified != null && { modified }),
    kind,
    browser: summary?.browser || null,
    total: summary?.total || 0,
  };
}

export function summaryFiles(summary?: StoredSummary | null): UploadedFile[] {
  if (summary?.files?.length) return summary.files;
  return String(summary?.fileName || '')
    .split(' + ')
    .filter(Boolean)
    .map((name) => ({ name }));
}

export function isAlreadyAdded(summary: StoredSummary | null | undefined, file: { name: string; size: number; lastModified: number }) {
  return summaryFiles(summary).some(
    (added) => added.name === file.name && added.size === file.size && added.modified === file.lastModified,
  );
}

export function fileKindLabel({ kind, browser }: { kind?: string | null; browser?: string | null }) {
  if (!kind) return browser || null;
  if (kind === 'History') return `${browser || 'Browser'} history`;
  return browser ? `${kind} · ${browser}` : kind;
}
