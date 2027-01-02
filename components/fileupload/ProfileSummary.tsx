import type { StoredSummary } from '@/lib/upload-summary';

function day(value: number, zone: 'utc' | 'local') {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: zone === 'utc' ? 'UTC' : undefined }).format(
    new Date(value),
  );
}

function profileFacts(summary: StoredSummary, zone: 'utc' | 'local') {
  const profile = summary.profile;
  if (!profile) return [];
  const facts: { label: string; value: string }[] = [];
  const browser = [summary.browser, profile.version].filter(Boolean).join(' ');
  if (browser) facts.push({ label: 'Browser', value: browser });
  if (profile.profileName) facts.push({ label: 'Profile', value: profile.profileName });
  if (profile.accounts?.length) facts.push({ label: 'Signed in', value: profile.accounts.join(', ') });
  if (profile.created) facts.push({ label: 'Created', value: day(profile.created, zone) });
  if (profile.searchEngine) facts.push({ label: 'Search engine', value: profile.searchEngine });
  if (profile.lastCleared) facts.push({ label: 'History last cleared', value: day(profile.lastCleared, zone) });
  return facts;
}

// Short profile card for the start page: what the profile is. The activity range sits above it.
export default function ProfileSummary({ summary, zone }: { summary: StoredSummary; zone: 'utc' | 'local' }) {
  const facts = profileFacts(summary, zone);
  if (facts.length < 2) return null;
  return (
    <dl
      aria-label="Profile"
      className="mt-4 grid w-full max-w-sm grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-md border border-white/10 bg-white/[0.02] px-3 py-2 text-left text-xs"
    >
      {facts.map(({ label, value }) => (
        <div key={label} className="contents">
          <dt className="text-gray-400">{label}</dt>
          <dd className="min-w-0 break-words text-gray-100" translate="no">
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
