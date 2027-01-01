'use client';

import BrowserMark from '@/components/fileupload/BrowserMark';
import { type DetectedProfile, describeProfile, profileSummaryLine, readProfileIdentity } from '@/lib/profile';
import { formatFileSize } from '@/lib/upload-summary';
import { ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface ProfileChooserProps {
  profiles: DetectedProfile[];
  onChoose: (profile: DetectedProfile) => void;
  onCancel: () => void;
}

function useIdentities(profiles: DetectedProfile[]) {
  const [names, setNames] = useState<Record<string, string>>({});
  useEffect(() => {
    let live = true;
    void Promise.all(profiles.map(async (profile) => [profile.id, await readProfileIdentity(profile)] as const)).then(
      (entries) => {
        if (live) setNames(Object.fromEntries(entries));
      },
    );
    return () => {
      live = false;
    };
  }, [profiles]);
  return names;
}

function historySize(profile: DetectedProfile) {
  const history = profile.sources.find((source) => source.kind === 'history');
  return history ? `${formatFileSize(history.file.size)} history` : null;
}

// Shown in place of the drop zone when a folder holds more than one profile (Default,
// Profile 1, ...). Each one is a different person's or role's browsing, so one is opened.
export default function ProfileChooser({ profiles, onChoose, onCancel }: ProfileChooserProps) {
  const identities = useIdentities(profiles);
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    titleRef.current?.focus();
  }, [profiles]);

  return (
    <section
      aria-labelledby="profile-chooser-title"
      onKeyDown={(event) => {
        if (event.key === 'Escape') onCancel();
      }}
      className="w-full rounded-lg border border-white/25 bg-[#1a1a1e] p-3 md:w-[500px]"
    >
      <h2
        id="profile-chooser-title"
        ref={titleRef}
        tabIndex={-1}
        className="px-1 text-sm font-medium text-gray-100 outline-none"
      >
        {profiles.length} profiles found
      </h2>
      <p className="px-1 text-xs text-balance text-gray-400">
        Open one now. To see two together, save each as a session, then open them together from Sessions.
      </p>
      <ul className="mt-3 space-y-2">
        {profiles.map((profile) => {
          const { family } = describeProfile(profile);
          const identity = identities[profile.id];
          return (
            <li key={profile.id}>
              <button
                type="button"
                onClick={() => onChoose(profile)}
                className="flex min-h-14 w-full items-center gap-3 rounded-md border border-white/15 px-3 py-2 text-left hover:border-white/40 hover:bg-white/[0.06] focus-visible:ring-2 focus-visible:ring-gray-300 focus-visible:outline-none"
              >
                <span className="-mx-4 -my-4 shrink-0 scale-50 text-gray-300">
                  <BrowserMark name={family} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-mono text-[13px] text-gray-100" translate="no">
                    {profile.name}
                  </span>
                  {identity && (
                    <span className="block truncate text-xs text-gray-200" translate="no">
                      {identity}
                    </span>
                  )}
                  <span className="block text-xs text-gray-400">
                    {[family, profileSummaryLine(profile), historySize(profile)].filter(Boolean).join(' · ')}
                  </span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-gray-400" aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        onClick={onCancel}
        className="mt-2 inline-flex h-9 items-center rounded px-3 text-xs text-gray-300 hover:bg-white/[0.06] hover:text-gray-100 focus-visible:ring-2 focus-visible:ring-gray-300 focus-visible:outline-none [@media(pointer:coarse)]:h-11"
      >
        Cancel
      </button>
    </section>
  );
}
