import { describe, expect, it } from 'vitest';
import { clearAllPatch, deriveActiveFilters, hasAnythingToClear } from './active-filters';
import { parseViewState, serializeViewState, type ViewState } from './view-state';

const ctx = { iocTotal: 3, timeZone: 'utc' as const };
const view = (query: string) => parseViewState(new URLSearchParams(query));
const derive = (query: string) => deriveActiveFilters(view(query), ctx);
const apply = (state: ViewState, patch: Partial<ViewState>) => ({ ...state, ...patch });

describe('active filters', () => {
  it('lists nothing for an untouched view', () => {
    expect(derive('')).toEqual([]);
    expect(hasAnythingToClear(view(''), [])).toBe(false);
  });

  it('gives event types one chip, the host limit one chip, and keeps both in the menu count', () => {
    const list = derive('types=Download,Visit&seen=3');
    expect(list.map((item) => item.label)).toEqual([
      'Type: Download, Visit',
      'Hosts seen 3 times or fewer',
    ]);
    expect(list.every((item) => item.menu)).toBe(true);
  });

  it('reads the legacy once flag as the host limit', () => {
    expect(derive('once=1').map((item) => item.id)).toEqual(['seen']);
  });

  it('shows one date chip for a preset, a custom range, or a timeline window', () => {
    expect(derive('span=7d').map((item) => item.label)).toEqual(['Last 7 days']);
    expect(derive('from=2026-01-01&to=2026-01-09').map((item) => item.label)).toEqual(['Dates 2026-01-01 – 2026-01-09']);
    const win = derive('win=1700000000000-1700003600000&from=2023-11-14&to=2023-11-14&span=custom');
    expect(win.map((item) => item.id)).toEqual(['win']);
  });

  it('shows the all-kinds timestamp warning and hidden count ranges', () => {
    const list = derive(`odd=any&rf=${encodeURIComponent(JSON.stringify({ apex_domain_count: { min: 3, max: null } }))}`);
    expect(list.map((item) => item.label)).toEqual(['Any timestamp warning', 'Visits to the apex: 3 or more']);
  });

  it('only shows the IOC chip when a list is loaded', () => {
    expect(derive('ioc=1').map((item) => item.id)).toEqual(['ioc']);
    expect(deriveActiveFilters(view('ioc=1'), { ...ctx, iocTotal: 0 })).toEqual([]);
  });

  it('removing a chip removes exactly that filter from the URL', () => {
    const query = 'q=host:a.com+host:b.com&types=Download&span=30d&seen=2&mark=pinned&odd=any&src=synced';
    const state = view(query);
    for (const item of deriveActiveFilters(state, ctx)) {
      const next = serializeViewState(apply(state, item.clear));
      const after = deriveActiveFilters(parseViewState(next), ctx);
      expect(after.map((filter) => filter.id)).not.toContain(item.id);
      expect(after.length).toBe(deriveActiveFilters(state, ctx).length - 1);
    }
  });

  it('clear all leaves only sort and page size', () => {
    const state = view('q=invoice+host:a.com&types=Download&span=7d&seen=2&ioc=1&mark=pinned&odd=any&src=synced&prof=1&sort=asc&per=50&page=3&rf=%7B%22url_count%22%3A%7B%22min%22%3A2%7D%7D');
    const next = parseViewState(serializeViewState(apply(state, clearAllPatch())));
    expect(serializeViewState(next).toString()).toBe('sort=asc&per=50');
    expect(deriveActiveFilters(next, ctx)).toEqual([]);
  });

  it('every filter key in the view state is either a chip, Clear all scope, or a known preference', () => {
    const preferences = new Set(['sort', 'per', 'page']);
    const covered = new Set(Object.keys(clearAllPatch()));
    for (const key of Object.keys(view(''))) {
      expect(covered.has(key) || preferences.has(key), `${key} has no chip or Clear all entry`).toBe(true);
    }
  });
});
