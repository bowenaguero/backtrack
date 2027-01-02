'use client';

import BrowserMark from '@/components/fileupload/BrowserMark';
import ProfileList from '@/components/fileupload/ProfileList';
import ProfileSummary from '@/components/fileupload/ProfileSummary';
import { readStoredTimeZone } from '@/lib/time';
import { cn } from '@/lib/utils';
import {
  fileKindLabel,
  formatFileSize,
  formatVisitRange,
  splitCounts,
  summaryFiles,
  typeNoun,
} from '@/lib/upload-summary';
import type { EventTypeCount, StoredSummary, UploadedFile } from '@/lib/upload-summary';
import { ChevronRight, Copy, TriangleAlert } from 'lucide-react';
import { toast } from 'sonner';
import { useId } from 'react';

function FileName({ name, id }: { name: string; id?: string }) {
  const dot = name.lastIndexOf('.');
  const split = dot > 0 && name.length - dot <= 8 ? dot : name.length;
  return (
    <p id={id} className="flex min-w-0 font-mono text-[13px] text-gray-100" title={name} translate="no">
      <span className="truncate">{name.slice(0, split)}</span>
      <span className="shrink-0">{name.slice(split)}</span>
    </p>
  );
}

async function copyHash(name: string, hash: string) {
  try {
    await navigator.clipboard.writeText(hash);
    toast(`Copied the SHA-256 of ${name}`);
  } catch {
    // Touch screens have no tooltip, so the hash itself is shown long enough to select.
    toast(`Couldn’t copy. SHA-256: ${hash}`, { duration: 30000 });
  }
}

interface FileRowProps {
  file: UploadedFile;
  /** Name the browser on each row only when the files come from more than one. */
  mixed: boolean;
  /** One file's row count is the headline, so it is left out. */
  only: boolean;
}

function FileRow({ file, mixed, only }: FileRowProps) {
  const nameId = useId();
  // With one browser, a history file is just "History".
  const label = mixed ? fileKindLabel(file) : fileKindLabel({ kind: file.kind === 'History' ? null : file.kind }) ?? file.kind ?? null;
  // "Bookmarks / Bookmarks" says nothing twice.
  const kind = label?.toLowerCase() === file.name.toLowerCase() ? null : label;
  const details = [kind, file.size != null ? formatFileSize(file.size) : null].filter(Boolean).join(' · ');
  return (
    <li className="px-3 py-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <FileName id={nameId} name={file.name} />
        {file.total != null && !only && (
          <p className="shrink-0 text-xs tabular-nums text-gray-300">
            {file.total.toLocaleString()} {file.total === 1 ? 'row' : 'rows'}
          </p>
        )}
      </div>
      <div className="flex min-h-6 items-center justify-between gap-3">
        <p className={cn('min-w-0 text-xs', file.note ? 'text-amber-200' : 'text-gray-400')}>
          {file.note || details}
        </p>
        {file.sha256 && (
          <button
            type="button"
            title={`SHA-256 ${file.sha256}`}
            aria-describedby={nameId}
            onClick={() => void copyHash(file.name, file.sha256!)}
            className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-1 font-mono text-[11px] text-gray-400 hover:bg-white/[0.06] hover:text-gray-100 focus-visible:ring-2 focus-visible:ring-gray-300 focus-visible:outline-none [@media(pointer:coarse)]:-my-2 [@media(pointer:coarse)]:min-h-11"
          >
            <span className="sr-only">Copy SHA-256 </span>
            <span aria-hidden="true">SHA-256</span> {file.sha256.slice(0, 8)}…
            <Copy className="size-3" aria-hidden="true" />
          </button>
        )}
      </div>
    </li>
  );
}

function Chips({ label, types, strong }: { label: string; types: EventTypeCount[]; strong?: boolean }) {
  if (!types.length) return null;
  return (
    <ul role="list" aria-label={label} className="flex flex-wrap justify-center gap-1">
      {types.map(({ type, count }) => (
        <li
          key={type}
          className={cn(
            'rounded-full border px-2.5 py-0.5 text-xs text-gray-300',
            strong ? 'border-transparent bg-white/10' : 'border-white/10',
          )}
        >
          <span className="font-medium tabular-nums text-gray-50">{count.toLocaleString()}</span> {typeNoun(type, count)}
        </li>
      ))}
    </ul>
  );
}

interface FileSummaryProps {
  summary: StoredSummary;
  browserLabel?: string | null;
  canReplace?: boolean;
}

export default function FileSummary({ summary, browserLabel, canReplace = true }: FileSummaryProps) {
  const zone = readStoredTimeZone();
  const range = formatVisitRange(summary.earliest, summary.latest, zone);
  const { activity, saved, activityTotal } = splitCounts(summary.eventTypes);
  const total = summary.total ?? 0;
  const files = summaryFiles(summary).filter((file) => file.kind !== 'Profile info');
  const collapsible = files.length > 3;
  const unread = files.filter((file) => file.note).length;
  const mixed = new Set(files.map((file) => file.browser).filter(Boolean)).size > 1;
  const headline = activityTotal || total;
  const noun = activityTotal
    ? `history ${activityTotal === 1 ? 'event' : 'events'}`
    : total === 1 ? 'record' : 'records';

  return (
    <div className="flex w-full flex-col items-center">
      <BrowserMark name={summary.browser || browserLabel} />
      <h2 className="mt-1 flex flex-col items-center">
        <span className="text-4xl font-semibold tabular-nums tracking-tight text-gray-50 sm:text-5xl">
          {headline.toLocaleString()}
        </span>{' '}
        <span className="text-sm font-normal text-gray-300">{noun}</span>
      </h2>
      {range && (
        <p className="mt-1 font-mono text-xs text-gray-400">
          {/* The range covers every record, not only the history counted above. */}
          {saved.length > 0 && activity.length > 0 && 'All data: '}
          {range} <span className="whitespace-nowrap">({zone === 'utc' ? 'UTC' : 'local time'})</span>
        </p>
      )}

      {(activity.length > 0 || saved.length > 0) && (
        <div role="group" aria-label="Record types" className="mt-3 flex flex-col items-center gap-1.5">
          <Chips label="History events" types={activity} strong />
          <Chips label="Other records" types={saved} />
        </div>
      )}

      <ProfileSummary summary={summary} zone={zone} />
      <ProfileList summary={summary} editable={canReplace} />

      {unread > 0 && (
        <p className="mt-3 flex items-center gap-1.5 text-xs text-amber-200">
          <TriangleAlert className="size-3.5" aria-hidden="true" />
          {unread} of {files.length} {files.length === 1 ? 'file' : 'files'} couldn’t be read
        </p>
      )}

      {files.length > 0 && (
        <details open={!collapsible || unread > 0 || undefined} className="group mt-3 w-full max-w-sm">
          <summary
            className={cn(
              'flex min-h-9 cursor-pointer list-none items-center justify-center gap-1 rounded text-xs text-gray-300 hover:text-gray-100 focus-visible:ring-2 focus-visible:ring-gray-300 focus-visible:outline-none [&::-webkit-details-marker]:hidden [@media(pointer:coarse)]:min-h-11',
              !collapsible && 'hidden',
            )}
          >
            <ChevronRight className="size-3.5 transition-transform group-open:rotate-90" aria-hidden="true" />
            {unread ? 'All files' : `${files.length} files read`}
          </summary>
          <ul
            role="list"
            aria-label="Files"
            tabIndex={files.length > 3 ? 0 : undefined}
            className="mt-1 w-full sm:max-h-72 divide-y divide-white/10 overflow-y-auto rounded-md border border-white/10 bg-white/[0.02] text-left focus-visible:ring-2 focus-visible:ring-gray-300 focus-visible:outline-none"
          >
            {files.map((file, at) => (
              <FileRow key={`${at}-${file.name}`} file={file} mixed={mixed} only={files.length === 1} />
            ))}
          </ul>
        </details>
      )}
      {files.length > 0 && (
        <p className="mt-2 w-full max-w-sm text-xs text-balance text-gray-400">
          Passwords and cookie values are never read. If the browser was open when you copied the files, the newest
          rows may be missing.
        </p>
      )}
    </div>
  );
}
