import { describe, expect, it } from 'vitest';
import { parseFraction, plainMath } from '@/lib/mathText';
import { LIMITS, MAX } from '@/lib/rateLimits';

describe('math as typed', () => {
  it.each([['3/4', { whole: 0, top: 3, bottom: 4 }], ['1 1/2', { whole: 1, top: 1, bottom: 2 }], [' 7 / 8 ', { whole: 0, top: 7, bottom: 8 }]])(
    'parseFraction %s', (s, want) => expect(parseFraction(s)).toEqual(want));
  it.each(['3/0', 'a/b', '3', ''])('parseFraction %s is null', (s) => expect(parseFraction(s)).toBeNull());
  it('turns LaTeX into the plain way to type it, and leaves prices alone', () => {
    expect(plainMath('\\(\\frac{1}{2}\\)')).toBe('1/2');
    expect(plainMath('3 \\times 4')).toBe('3 × 4');
    expect(plainMath('It costs $5 and $6 now')).toBe('It costs $5 and $6 now');
    expect(plainMath('no math here')).toBe('no math here');
  });
});

describe('rate limits (lib/rateLimits.ts)', () => {
  it('every limit is a positive number', () => {
    for (const [name, r] of Object.entries(LIMITS)) {
      for (const k of ['perSession', 'perAddress', 'windowSec'] as const) expect(r[k], `${name}.${k}`).toBeGreaterThan(0);
      if ('perDay' in r && r.perDay !== undefined) expect(r.perDay, `${name}.perDay`).toBeGreaterThan(0);
    }
    for (const [k, v] of Object.entries(MAX)) expect(v, k).toBeGreaterThan(0);
  });
  it('one session never gets more than its address', () => {
    for (const [name, r] of Object.entries(LIMITS)) expect(r.perSession, name).toBeLessThanOrEqual(r.perAddress);
  });
});
