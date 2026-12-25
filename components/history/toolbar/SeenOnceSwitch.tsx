'use client';

import { memo, useState } from 'react';
import { useHistoryFilters } from '../context/HistoryContext';

const SeenOnceSwitch = memo(function SeenOnceSwitch() {
  const { seen, setSeen } = useHistoryFilters();
  const active = seen != null;
  const value = seen ?? 1;
  const unit = value === 1 ? 'time' : 'times';
  const [draft, setDraft] = useState<string | null>(null);

  const edit = (text: string) => {
    setDraft(text);
    const count = Math.floor(Number(text));
    if (text.trim() && count >= 1) setSeen(count);
  };

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        role="switch"
        aria-checked={active}
        title={active ? `Showing hosts seen ${value} ${unit} or fewer` : 'Show every host'}
        onClick={() => setSeen(active ? null : value)}
        className="flex min-h-11 w-full items-center justify-between gap-3 rounded-md border border-white/15 bg-[#1c1c22] px-3 text-left text-sm font-medium text-[#f4f4f5] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d4d4d8]"
      >
        <span>Rare hosts only</span>
        <span
          className={`relative h-6 w-11 shrink-0 rounded-full ${active ? 'bg-[#d4d4d8]' : 'bg-[#3f3f4a]'}`}
          aria-hidden="true"
        >
          <span
            className={`absolute top-0.5 size-5 rounded-full ${active ? 'left-5 bg-[#16161a]' : 'left-0.5 bg-[#d4d4d8]'}`}
          />
        </span>
      </button>
      <label className="flex items-center gap-2 text-sm text-[#d4d4d8]">
        <span>Seen</span>
        <input
          type="number"
          min={1}
          step={1}
          inputMode="numeric"
          disabled={!active}
          value={draft ?? value}
          aria-label="Times or fewer"
          onChange={(event) => edit(event.target.value)}
          onBlur={() => setDraft(null)}
          className="h-9 w-14 rounded-md border border-white/20 bg-[#1c1c22] px-2 text-center text-sm tabular-nums text-[#f4f4f5] disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d4d4d8]"
        />
        <span>{unit} or fewer</span>
      </label>
    </div>
  );
});

export default SeenOnceSwitch;
