import { preferencesInfo } from '../browser-parser/preferences';
import type { DetectedProfile } from './detect';

// Whose profile this is, read from Preferences before anything is imported, so the
// chooser can say more than "Default" and "Profile 1". Empty when the file is absent.
export async function readProfileIdentity(profile: DetectedProfile): Promise<string> {
  const source = profile.sources.find((candidate) => candidate.kind === 'preferences');
  if (!source) return '';
  try {
    const info = preferencesInfo(JSON.parse(await source.file.text()));
    return [info.profileName, ...(info.accounts ?? [])].filter(Boolean).join(' · ');
  } catch {
    return '';
  }
}
