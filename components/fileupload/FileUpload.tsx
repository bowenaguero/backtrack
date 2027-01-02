'use client';

import { useLiveQuery } from 'dexie-react-hooks';
import { m } from '@/components/motion/m';
import WipeDataButton from '@/components/history/toolbar/WipeDataButton';
import FileSummary from '@/components/fileupload/FileSummary';
import TrackProgress from '@/components/fileupload/TrackProgress';
import { GettingStartedLink } from '@/components/guide';
import SampleMenu, { type SampleChoice } from '@/components/fileupload/SampleMenu';
import ProfileChooser from '@/components/fileupload/ProfileChooser';
import ReplaceDialog from '@/components/fileupload/ReplaceDialog';
import InvestigationDialogs from '@/components/history/toolbar/InvestigationDialogs';
import { Button } from '@/components/ui/button';
import useHasStoredHistory from '@/hooks/useHasStoredHistory';
import { useHistoryWorker } from '@/hooks/useHistoryWorker';
import db from '@/lib/db';
import { isJsonHeader, isSqliteHeader } from '@/lib/sqlite';
import { describeOpened, openLightInvestigation, restoreSessions } from '@/lib/investigation-io';
import { liveProfiles } from '@/lib/profiles';
import { looksLikeInvestigation } from '@/lib/investigation';
import { isGzipHeader } from '@/lib/session-file';
import { getUploadStatus } from '@/lib/upload-status';
import { cn } from '@/lib/utils';
import { formatFileSize, guessBrowserLabel, describeCounts, isAlreadyAdded, stageLabel } from '@/lib/upload-summary';
import {
  type DetectedProfile,
  type ProfileEntry,
  canPickDirectory,
  detectProfiles,
  entriesFromFileList,
  entriesFromFiles,
  entriesFromZip,
  filesFromDrop,
  isPickAborted,
  isZipHeader,
  loadSampleProfile,
  pickDirectory,
  pickWithInput,
  profileLabel,
  describeProfile,
} from '@/lib/profile';
import { useDropzone } from 'react-dropzone';
import { ArrowRight, FilePlus2, FileWarning, FolderOpen, FolderSearch, Upload } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { RecentSessions } from '@/components/sessions';
import { getSavedBlob, type SavedSessionInfo } from '@/lib/saved-sessions';
import { type ChangeEvent, memo, useCallback, useEffect, useRef, useState } from 'react';

function stagePercent(progress: { stage: string; percent?: number } | null) {
  const floors: Record<string, number> = {
    reading: 8,
    init: 18,
    counting: 28,
    collecting: 40,
    stats: 62,
    streaming: 70,
    processing: 70,
    complete: 100,
  };
  return Math.max(progress?.percent || 0, floors[progress?.stage ?? ''] || 0);
}

function useDisplayedPercent(target: number, active: boolean) {
  const shownRef = useRef(0);
  const [shown, setShown] = useState(0);
  const reduce =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    if (!active) {
      shownRef.current = 0;
      return undefined;
    }

    if (reduce) {
      shownRef.current = target;
      const frame = requestAnimationFrame(() => setShown(target));
      return () => cancelAnimationFrame(frame);
    }

    let frame = 0;
    const tick = () => {
      const goal = Math.max(target, shownRef.current);
      const delta = goal - shownRef.current;
      const next = Math.abs(delta) < 0.4 ? goal : shownRef.current + delta * 0.18;
      shownRef.current = next;
      setShown(next);
      if (next !== goal) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, active, reduce]);

  if (!active) return 0;
  return reduce ? target : shown;
}

const FileUpload = memo(function FileUpload() {
  const {
    parseHistory,
    parseProfile,
    progress,
    error,
    summary,
    isProcessing,
    reset,
    save,
    summaryStored,
    cancelSave,
  } = useHistoryWorker();
  const { hasData, isLoading } = useHasStoredHistory();
  const savedSummary = useLiveQuery(async () => {
    const row = await db.summary.get('current');
    return row ?? null;
  });
  const viewRef = useRef<HTMLAnchorElement>(null);
  const addInputRef = useRef<HTMLInputElement>(null);
  const droppedFolder = useRef(false);
  const [choices, setChoices] = useState<DetectedProfile[] | null>(null);
  const addingRef = useRef(false);
  const [fileMeta, setFileMeta] = useState<{ name: string; size: number; browser: string | null } | null>(null);
  const [localError, setLocalError] = useState<{ title: string; detail: string } | null>(null);
  const [restore, setRestore] = useState<{ name: string; percent: number } | null>(null);
  const [notice, setNotice] = useState('');
  const [noticeFading, setNoticeFading] = useState(false);
  // A drop that is waiting for a yes, because it would replace what is open.
  const [pending, setPending] = useState<{ files: File[]; folder: boolean; canAdd: boolean } | null>(null);
  const draggedIn = useRef(false);
  const fromRecents = useRef(false);
  const recentId = useRef<string | undefined>(undefined);

  const restoring = restore !== null;
  const parsing = isProcessing || restoring;
  const shownProgress = restore ? { stage: 'restoring', percent: restore.percent } : progress;
  const succeeded = !parsing && !error && !localError && (summary?.total ?? 0) > 0;
  const empty = !parsing && !error && !localError && summary?.total === 0;
  const failed = !parsing && (localError || error);
  const shownPercent = useDisplayedPercent(stagePercent(shownProgress), parsing);

  useEffect(() => {
    if (!notice) return undefined;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const hold = window.setTimeout(() => {
      if (reduce) {
        setNotice('');
        setNoticeFading(false);
        return;
      }
      setNoticeFading(true);
    }, 2500);
    return () => window.clearTimeout(hold);
  }, [notice]);

  useEffect(() => {
    if (!noticeFading) return undefined;
    const hide = window.setTimeout(() => {
      setNotice('');
      setNoticeFading(false);
    }, 800);
    return () => window.clearTimeout(hide);
  }, [noticeFading]);

  const router = useRouter();
  const openSaved = useCallback(async (file: Blob & { name?: string }, session: boolean, add = false) => {
    setFileMeta(null);
    const fileName = file.name ?? 'Saved session';
    if (session) setRestore({ name: fileName, percent: 2 });
    const result = session
      ? await restoreSessions([{ blob: file, name: fromRecents.current ? fileName : '', id: recentId.current }], {
          add,
          onProgress: (rows, total) =>
            setRestore({ name: fileName, percent: Math.min(98, 2 + (rows / Math.max(total, 1)) * 96) }),
        })
      : await openLightInvestigation(file);
    setRestore(null);
    if (!result.ok) {
      setLocalError({ title: 'This investigation could not be opened', detail: result.error });
      return;
    }
    if (result.restored && fromRecents.current) {
      fromRecents.current = false;
      router.push('/viewer');
      return;
    }
    setNotice(
      result.restored
        ? `${describeOpened(result)}.`
        : `${describeOpened(result)}. Add a history file to see them in context.`,
    );
  }, [router]);

  const openRecent = useCallback(
    async (session: SavedSessionInfo) => {
      const blob = await getSavedBlob(session.id);
      if (!blob) {
        setLocalError({ title: 'This session is no longer saved', detail: 'The browser may have cleared it.' });
        return;
      }
      setNotice('');
      setLocalError(null);
      fromRecents.current = true;
      recentId.current = session.id;
      await openSaved(Object.assign(blob, { name: session.name }), true);
    },
    [openSaved],
  );

  const readFile = useCallback(
    async (file: File, options?: { append?: boolean }) => {
      setNotice('');
      setLocalError(null);
      if (options?.append && isAlreadyAdded(savedSummary, file)) {
        setNotice(`${file.name} is already added.`);
        return;
      }
      addingRef.current = Boolean(options?.append);
      setFileMeta({
        name: file.name,
        size: file.size,
        browser: guessBrowserLabel(file.name),
      });

      const header = new Uint8Array(await file.slice(0, 16).arrayBuffer());
      if (isGzipHeader(header) || (isJsonHeader(header) && looksLikeInvestigation(await file.slice(0, 512).text()))) {
        await openSaved(file, isGzipHeader(header), options?.append);
        return;
      }
      if (file.size === 0) {
        setLocalError({
          title: 'This file is empty',
          detail: 'Choose a History, places.sqlite, or History.db file.',
        });
        return;
      }
      if (!isSqliteHeader(header) && !isJsonHeader(header)) {
        setLocalError({
          title: 'This file is not a SQLite database',
          detail: 'Choose a History, places.sqlite, or History.db file.',
        });
        return;
      }
      await parseHistory(file, options);
    },
    [parseHistory, openSaved, savedSummary],
  );

  const loadProfile = useCallback(
    async (profile: DetectedProfile) => {
      setChoices(null);
      setNotice('');
      setLocalError(null);
      addingRef.current = false;
      setFileMeta({
        name: profileLabel(profile),
        size: profile.sources.reduce((sum, source) => sum + source.file.size, 0),
        browser: describeProfile(profile).family,
      });
      await parseProfile(profile);
    },
    [parseProfile],
  );

  const readProfile = useCallback(
    async (entries: ProfileEntry[]) => {
      setNotice('');
      setLocalError(null);
      setChoices(null);
      const profiles = detectProfiles(entries);
      if (profiles.length === 0) {
        setLocalError({
          title: 'No browser profile found',
          detail:
            'Choose the profile folder itself (Default, Profile 1, or the Firefox profile) or a zip of it. Backtrack looks for History, places.sqlite, Cookies, Bookmarks and similar files.',
        });
        return;
      }
      if (profiles.length === 1) await loadProfile(profiles[0]);
      else setChoices(profiles);
    },
    [loadProfile],
  );

  const readPicked = useCallback(
    async (files: File[]) => {
      setNotice('Looking for browser files…');
      setFileMeta({
        name: files.length === 1 ? files[0].name : `${files.length} files`,
        size: files.reduce((sum, file) => sum + file.size, 0),
        browser: null,
      });
      try {
        const entries: ProfileEntry[] = [];
        for (const file of files) {
          const header = new Uint8Array(await file.slice(0, 4).arrayBuffer());
          if (isZipHeader(header)) entries.push(...(await entriesFromZip(file)));
          else entries.push(...entriesFromFiles([file]));
        }
        await readProfile(entries);
      } catch {
        setNotice('');
        setLocalError({ title: 'That zip could not be read', detail: 'Choose a zip of the profile folder, or the folder itself.' });
      }
    },
    [readProfile],
  );

  const openDropped = useCallback(
    async (acceptedFiles: File[], folder: boolean) => {
      if (acceptedFiles.length === 0) {
        setNotice('');
        setLocalError(
          folder
            ? {
                title: 'No browser profile found',
                detail:
                  'That folder has no History, places.sqlite, Cookies, Bookmarks or similar files. Drop the profile folder itself.',
              }
            : { title: 'No file selected', detail: 'Choose a History, places.sqlite, or History.db file.' },
        );
        return;
      }
      if (!folder && acceptedFiles.length === 1) {
        const [file] = acceptedFiles;
        const header = new Uint8Array(await file.slice(0, 4).arrayBuffer());
        if (!isZipHeader(header)) {
          await readFile(file);
          return;
        }
      }
      if (folder) await readProfile(entriesFromFiles(acceptedFiles));
      else await readPicked(acceptedFiles);
    },
    [readFile, readProfile, readPicked],
  );

  // Only the drop event carries folder entries, and they must be read before anything awaits.
  const getFilesFromEvent = useCallback(async (event: unknown) => {
    const evt = event as Event & { dataTransfer?: DataTransfer | null; target?: EventTarget | null };
    if (evt.type === 'drop' && evt.dataTransfer) {
      draggedIn.current = true;
      const dropped = await filesFromDrop(evt.dataTransfer);
      droppedFolder.current = dropped.folder;
      return dropped.files;
    }
    if (evt.type === 'change') return Array.from((evt.target as HTMLInputElement).files ?? []);
    return [];
  }, []);

  const chooseFolder = useCallback(async () => {
    setNotice('');
    setLocalError(null);
    let entries: ProfileEntry[];
    try {
      if (canPickDirectory()) entries = await pickDirectory();
      else {
        const files = await pickWithInput();
        if (files.length === 0) return;
        entries = entriesFromFileList(files);
      }
    } catch (error) {
      if (isPickAborted(error)) return;
      setLocalError({
        title: 'That folder could not be opened',
        detail:
          'Browsers block their own live profile folder. Close the browser, copy the profile folder to your Desktop, then choose the copy.',
      });
      return;
    }
    await readProfile(entries);
  }, [readProfile]);


  const onAddFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const [file] = event.target.files ?? [];
    event.target.value = '';
    if (file) await readFile(file, { append: true });
  };

  // Once saved, the stored summary is the live one: it changes when a profile is renamed or removed.
  const storedShown = (savedSummary?.total ?? 0) > 0 && (summaryStored || !summary);
  const displaySummary = storedShown
    ? savedSummary
    : (summary?.total ?? 0) > 0
      ? summary
      : null;
  const showingFile = !parsing && Boolean(displaySummary);
  const { status, locked } = getUploadStatus({
    parsing,
    showingFile,
    summary,
    summaryStored,
    save,
    hasData,
    isLoading,
    savedSummary,
  });
  const onDrop = useCallback(
    async (acceptedFiles: File[]) => {
      const folder = droppedFolder.current;
      const dragged = draggedIn.current;
      droppedFolder.current = false;
      draggedIn.current = false;
      // The dropzone stays live while a save runs, so a drop is taken and ignored
      // rather than handed to the browser, which would leave the page.
      if (locked) return;
      if (!dragged || !showingFile || acceptedFiles.length === 0) {
        await openDropped(acceptedFiles, folder);
        return;
      }
      let canAdd = false;
      if (!folder && acceptedFiles.length === 1) {
        const [file] = acceptedFiles;
        const header = new Uint8Array(await file.slice(0, 16).arrayBuffer());
        const notesOnly = isJsonHeader(header) && looksLikeInvestigation(await file.slice(0, 512).text());
        if (notesOnly) {
          await openDropped(acceptedFiles, folder);
          return;
        }
        canAdd = isSqliteHeader(header) || isJsonHeader(header) || isGzipHeader(header);
      }
      setPending({ files: acceptedFiles, folder, canAdd });
    },
    [openDropped, showingFile, locked],
  );
  const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
    onDrop,
    getFilesFromEvent,
    multiple: true,
    // A loaded card holds buttons and text; clicking it must not start a new import.
    noClick: showingFile || locked,
    noKeyboard: showingFile || locked,
  });

  const chooseAnother = () => {
    setLocalError(null);
    if (addingRef.current) addInputRef.current?.click();
    else open();
  };

  const loadSample = async (sample: SampleChoice) => {
    setNotice('');
    setLocalError(null);
    try {
      if (sample.profile) {
        await loadProfile(await loadSampleProfile());
        return;
      }
      const response = await fetch(`/samples/${sample.file}`);
      if (!response.ok) throw new Error('Sample unavailable');
      const blob = await response.blob();
      await readFile(new File([blob], sample.file, { type: 'application/vnd.sqlite3' }));
    } catch {
      setLocalError({
        title: 'The sample could not be loaded',
        detail: 'Choose a history file instead.',
      });
    }
  };

  const handleWiped = () => {
    reset();
    setFileMeta(null);
    setLocalError(null);
    setNoticeFading(false);
    setNotice('History cleared.');
  };

  const handleCancelSave = async () => {
    await cancelSave();
    handleWiped();
    setNotice('Save cancelled.');
  };

  const browserLabel = showingFile
    ? displaySummary?.browser || fileMeta?.browser || 'Browser history'
    : fileMeta?.browser;

  // An extra file (Login Data, Cookies…) cannot say which profile it belongs to.
  const manyProfiles = liveProfiles(displaySummary?.profiles).length > 1;
  const saving = status === 'saving';
  const showSaved = status === 'saved';
  const hideIntro = status !== 'idle' || showingFile || hasData;

  useEffect(() => {
    if (!showSaved || !succeeded) return;
    if (window.matchMedia('(pointer: fine)').matches) {
      viewRef.current?.focus();
    }
  }, [showSaved, succeeded]);
  const dropzoneHeight = showingFile
    ? 'min-h-[220px] px-3 py-6 sm:px-5'
    : failed || empty
      ? 'min-h-[250px] py-5 md:min-h-[280px]'
      : 'h-[200px] sm:h-[250px] md:h-[280px]';
  const choosing = Boolean(choices) && !parsing;
  // One region that is always on the page, so each step is announced as its text changes.
  const announcement = parsing
    ? 'Reading files'
    : choosing
      ? `${choices!.length} profiles found. Choose one.`
      : saving
        ? 'Saving history'
        : showSaved && succeeded
          ? `Done. ${describeCounts(displaySummary)} loaded.`
          : '';
  const cancelChoices = () => {
    setChoices(null);
    requestAnimationFrame(() => {
      if (viewRef.current) viewRef.current.focus();
      else document.querySelector<HTMLElement>('[data-drag-active]')?.focus();
    });
  };
  const restoredAt = showSaved && !summary ? savedSummary?.importedAt : undefined;
  const problem = (
    <div
      role={failed ? 'alert' : undefined}
      onClick={(event) => event.stopPropagation()}
      className="flex w-full cursor-default flex-col items-center gap-2 text-center"
    >
      <FileWarning className="size-8 text-red-300" aria-hidden="true" />
      <p className="text-sm font-medium text-gray-100">
        {failed ? localError?.title || 'This file could not be read' : 'This file has no history rows.'}
      </p>
      <p className="max-w-sm text-sm text-balance text-gray-300">
        {failed
          ? localError?.detail || error?.message || 'Choose a History, places.sqlite, or History.db file.'
          : 'It may have been cleared, or this is the wrong file.'}
      </p>
      {fileMeta && (
        <p className="max-w-full truncate text-xs text-gray-400" title={fileMeta.name}>
          <span translate="no">{fileMeta.name}</span> · {formatFileSize(fileMeta.size)}
          {fileMeta.browser ? ` · ${fileMeta.browser}` : ''}
        </p>
      )}
      <Button variant="secondary" onClick={chooseAnother} className="mt-1 h-11">
        <FolderOpen className="size-4" aria-hidden="true" />
        Choose another file
      </Button>
    </div>
  );

  return (
    <div className="flex w-full max-w-[340px] flex-col items-center gap-4 sm:max-w-[400px] md:max-w-[720px]">
      <p role="status" className="sr-only">{announcement}</p>

      {showingFile && (failed || empty) && !choosing && (
        <div className="w-full rounded-lg border border-red-400/70 bg-[#1a1a1e] p-4 md:w-[500px]">{problem}</div>
      )}

      <m.div
        {...getRootProps({
          ...(showingFile
            ? { role: 'region', 'aria-label': 'Loaded history' }
            : { 'aria-label': 'Upload browser history file or profile folder' }),
        })}
        data-drag-active={isDragActive ? 'true' : 'false'}
        animate={{ scale: isDragActive ? 1.015 : 1, y: isDragActive ? -2 : 0 }}
        transition={{ type: 'spring', duration: 0.2, bounce: 0.16 }}
        className={cn(
          'relative flex w-full items-center justify-center rounded-lg bg-[#1a1a1e]/95 outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-gray-200 focus-visible:ring-offset-2 focus-visible:ring-offset-[#18181b] md:w-[500px]',
          showingFile || parsing ? 'border border-white/25' : 'border-2 border-dashed border-gray-400',
          locked || showingFile ? 'cursor-default' : 'cursor-pointer hover:border-blue-400 hover:bg-gray-900',
          dropzoneHeight,
          (failed || empty) && 'border-red-400/70',
          isDragActive && 'border-white shadow-[0_0_0_1px_rgba(255,255,255,0.35),0_10px_28px_rgba(0,0,0,0.35)]',
          choosing && 'hidden',
        )}
        aria-disabled={locked || undefined}
      >
        <input {...getInputProps({ 'aria-hidden': true })} />
        {isDragActive && showingFile && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-white bg-[#18181b]">
            <Upload className="size-10 text-gray-100" aria-hidden="true" />
            <p className="text-sm text-gray-100">{manyProfiles ? 'Drop to replace what’s open' : 'Drop to replace or add'}</p>
          </div>
        )}
        <m.div
          key={parsing ? 'parsing' : showingFile ? 'ready' : 'idle'}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className="flex w-full flex-col items-center gap-2 px-4 text-center"
        >
          {showingFile && displaySummary ? (
            <FileSummary
              summary={displaySummary}
              browserLabel={browserLabel}
              canReplace={!locked}
            />
          ) : parsing ? (
            <div className="w-full max-w-sm">
              <p className="truncate font-mono text-sm text-gray-200" translate="no">{restore?.name ?? fileMeta?.name}</p>
              <div
                role="progressbar"
                aria-label="Reading"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(shownPercent)}
                aria-valuetext={stageLabel(shownProgress?.stage ?? '')}
                className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-gray-700"
              >
                <div
                  className="h-full w-full origin-left bg-gray-200 motion-safe:transition-transform motion-safe:duration-300"
                  style={{ transform: `scaleX(${Math.max(shownPercent, 2) / 100})` }}
                />
              </div>
              <p className="mt-2 truncate text-sm text-gray-300">
                {!restoring && 'Step 1 of 2 · '}
                {shownProgress && 'file' in shownProgress && shownProgress.file
                  ? `Reading ${shownProgress.file}…`
                  : stageLabel(shownProgress?.stage ?? '')}
              </p>
              {shownProgress && 'processedRows' in shownProgress && Boolean(shownProgress.processedRows) && (
                <p className="font-mono text-xs tabular-nums text-gray-400">
                  {shownProgress.processedRows!.toLocaleString()} rows read
                </p>
              )}
            </div>
          ) : failed || empty ? (
            problem
          ) : (
            <>
              <Upload className="size-10 text-gray-300" aria-hidden="true" />
              <p className="text-sm text-gray-200">
                {isDragActive ? (
                  'Release to read this'
                ) : (
                  <>
                    <span className="[@media(pointer:coarse)]:hidden">Drop a history file or profile folder</span>
                    <span className="hidden [@media(pointer:coarse)]:inline">Tap to choose a history file or zip</span>
                  </>
                )}
                <span className="mt-1 block text-xs text-gray-400">
                  <span className="[@media(pointer:coarse)]:hidden">Zips and exported sessions work too</span>
                  <span className="hidden [@media(pointer:coarse)]:inline">A zipped profile folder works too</span>
                </span>
              </p>
            </>
          )}
        </m.div>
      </m.div>

      {restoredAt && !choosing && (
        <p className="-mt-2 text-xs text-gray-400">
          Kept in this browser since{' '}
          <time dateTime={new Date(restoredAt).toISOString()}>
            {new Intl.DateTimeFormat(undefined, {
              year: 'numeric',
              month: 'short',
              day: 'numeric',
              hour: 'numeric',
              minute: '2-digit',
              timeZoneName: 'short',
            }).format(new Date(restoredAt))}
          </time>
        </p>
      )}

      <div
        className={cn(
          'flex w-full flex-wrap items-start justify-center gap-x-1 gap-y-2 text-sm md:flex-nowrap',
          (saving || showSaved) && 'min-h-[7rem] sm:min-h-11',
          choosing && 'hidden',
        )}
      >
        {!hideIntro && (
          <div className="flex flex-wrap items-center justify-center gap-x-1 gap-y-2 md:flex-nowrap">
            <GettingStartedLink appearance="soft" />
            <button
              type="button"
              onClick={chooseFolder}
              className="group inline-flex min-h-11 items-center gap-1.5 rounded-md border border-white/25 px-3 text-sm text-gray-100 hover:bg-white/[0.06] hover:text-white focus-visible:ring-2 focus-visible:ring-gray-300 focus-visible:outline-none motion-safe:transition-colors motion-safe:active:scale-[0.98] [@media(pointer:coarse)]:hidden"
            >
              <FolderSearch className="size-4" aria-hidden="true" />
              Choose folder
            </button>
            <SampleMenu onChoose={loadSample} />
          </div>
        )}
        {saving && (
          <TrackProgress label="Step 2 of 2 · Saving history…" saved={save.saved} total={save.total}>
            <button
              type="button"
              onClick={handleCancelSave}
              className="inline-flex h-7 items-center rounded px-2 text-xs text-gray-300 hover:bg-white/[0.06] hover:text-gray-100 focus-visible:ring-2 focus-visible:ring-gray-300 focus-visible:outline-none"
            >
              Cancel
            </button>
          </TrackProgress>
        )}
        {showSaved && (
          <div className="flex w-full max-w-sm flex-col items-stretch gap-2">
            <Button asChild className="h-11 w-full">
              <Link ref={viewRef} href="/viewer">
                <ArrowRight className="size-4" aria-hidden="true" />
                {succeeded ? 'View history' : 'View saved history'}
              </Link>
            </Button>
            <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
              {!manyProfiles && (
                <Button
                  variant="ghost"
                  onClick={() => addInputRef.current?.click()}
                  className="h-11 border border-white/15 text-gray-200 hover:bg-white/[0.06] sm:h-9 sm:border-transparent"
                >
                  <FilePlus2 className="size-4" aria-hidden="true" />
                  Add another file
                </Button>
              )}
              <WipeDataButton
                onWiped={handleWiped}
                className="h-11 justify-center text-gray-400 hover:text-red-300 sm:h-9"
              />
            </div>
          </div>
        )}
        {showSaved && (
          <input
            ref={addInputRef}
            type="file"
            hidden
            aria-label="Add another browser file"
            onChange={onAddFile}
          />
        )}
      </div>

      {!hideIntro && !choosing && !failed && !empty && (
        <div className="-mt-2 max-w-sm text-xs text-balance text-gray-400">
          <p>Your files are read in this browser and never uploaded.</p>
          <p className="[@media(pointer:coarse)]:hidden">
            Profile folder? Close the browser and copy the folder first.
          </p>
          <Link
            href="/getting-started#find-file"
            className="inline-flex min-h-11 items-center rounded-sm px-2 text-gray-200 underline underline-offset-4 hover:text-white focus-visible:ring-2 focus-visible:ring-gray-300 focus-visible:outline-none"
          >
            Where is my history file?
          </Link>
        </div>
      )}

      {(status === 'save-failed' || status === 'unfinished') && !parsing && (
        <div className="flex w-full flex-col items-center gap-3">
          <p className="max-w-sm text-center text-sm text-gray-300">
            {status === 'save-failed'
              ? 'This history didn’t finish saving. Start over and try the file again.'
              : 'Saving didn’t finish. Start over and try the file again.'}
          </p>
          <WipeDataButton onWiped={handleWiped} className="h-11 md:h-11" />
        </div>
      )}

      {choices && !parsing && (
        <ProfileChooser profiles={choices} onChoose={loadProfile} onCancel={cancelChoices} />
      )}

      <ReplaceDialog
        name={
          pending &&
          (pending.folder
            ? 'The dropped folder'
            : pending.files.length === 1
              ? pending.files[0].name
              : `${pending.files.length} files`)
        }
        contents={describeCounts(displaySummary)}
        onCancel={() => setPending(null)}
        onReplace={() => {
          const drop = pending!;
          setPending(null);
          void openDropped(drop.files, drop.folder);
        }}
        onAdd={
          pending?.canAdd && !manyProfiles && showSaved
            ? () => {
                const [file] = pending.files;
                setPending(null);
                void readFile(file, { append: true });
              }
            : undefined
        }
      />

      <InvestigationDialogs />

      <div aria-live="polite" className="min-h-6 text-center empty:hidden">
        {notice && (
          <p
            className={`text-sm text-gray-400 motion-safe:transition-opacity motion-safe:duration-700 ${noticeFading ? 'motion-safe:opacity-0' : ''}`}
          >
            {notice}
          </p>
        )}

      </div>

      {!hideIntro && !parsing && !choosing && <RecentSessions onOpen={openRecent} />}
    </div>
  );
});

export default FileUpload;
