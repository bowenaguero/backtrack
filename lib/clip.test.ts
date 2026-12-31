import { describe, expect, it } from 'vitest';
import { clip, showDirectionControls } from './clip';

describe('clip', () => {
  it('leaves short text alone', () => {
    expect(clip('abc', 5)).toBe('abc');
    expect(clip(null, 5)).toBe('');
  });
  it('cuts long text and adds an ellipsis', () => {
    expect(clip('abcdef', 3)).toBe('abc…');
  });
  it('does not split a surrogate pair', () => {
    expect(clip('a😀b', 2)).toBe('a…');
  });
  it('shows direction overrides instead of applying them', () => {
    expect(clip('invoice\u202egpj.exe', 50)).toBe('invoice‹U+202E›gpj.exe');
    expect(showDirectionControls('a\u2066b\u2069\u200f')).toBe('a‹U+2066›b‹U+2069›‹U+200F›');
  });
  it('leaves ordinary right-to-left text alone', () => {
    expect(showDirectionControls('שלום עולם')).toBe('שלום עולם');
  });
});
