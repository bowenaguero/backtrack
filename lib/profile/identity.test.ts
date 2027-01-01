import { describe, expect, it } from 'vitest';
import { detectProfiles } from './detect';
import { readProfileIdentity } from './identity';

const profileWith = (preferences: string) =>
  detectProfiles([
    { path: 'Default/History', file: new File([''], 'History') },
    { path: 'Default/Preferences', file: new File([preferences], 'Preferences') },
  ])[0];

describe('readProfileIdentity', () => {
  it('names the profile and its signed-in account', async () => {
    const profile = profileWith(
      JSON.stringify({ profile: { name: 'Analyst' }, account_info: [{ email: 'a@example.com' }] }),
    );
    expect(await readProfileIdentity(profile)).toBe('Analyst · a@example.com');
  });

  it('is empty when Preferences cannot be read', async () => {
    expect(await readProfileIdentity(profileWith('not json'))).toBe('');
  });
});
