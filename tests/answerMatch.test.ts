import { describe, expect, it } from 'vitest';
import { acceptedAnswers, answerMatches, asksSimplest, parseNumber } from '@/lib/canvas/answerMatch';

// Typed answers ("Type the answer", "Fill in the blank"): checked forgivingly, never wrongly
describe('parseNumber', () => {
  it.each([
    ['3/4', 0.75], ['.75', 0.75], ['0.75', 0.75], ['6/8', 0.75], ['1 1/2', 1.5], ['-2', -2], ['−2', -2],
    ['1,000', 1000], ['75%', 0.75], ['5 feet', 5], ['x = 5', 5], ['3/4 of a pizza', 0.75],
  ])('%s is %s', (typed, want) => expect(parseNumber(typed)).toBeCloseTo(want));
  it.each(['five', 'abc', '1/0', '', '3:15'])('%s is not a number', (typed) => expect(parseNumber(typed)).toBeNull());
});

describe('answerMatches', () => {
  it.each([
    ['3/4', '0.75'], ['0.75', '3/4 | 0.75'], ['1.5', '1 1/2'], ['5', '5 feet'], ['5 feet', '5'], ['x = 5', '5'],
    ['seven', 'seven'], ['sevn', 'seven'], ['  The Edo period ', 'Edo period'], ['$1.35', '1.35'], ['3:15', '3:15'],
    ['Canción', 'cancion'],
    // any alphabet (was: a-z only, so these could never be right)
    ['江戸', '江戸'], ['えど', '江戸 | えど'], ['Москва', 'москва'], ['Αθήνα', 'αθηνα'],
  ])('%s is right for %s', (typed, key) => expect(answerMatches(typed, key)).toBe(true));
  it.each([
    ['4', '5'], ['eight', 'seven'], ['京都', '江戸'], ['', '5'], ['   ', 'anything'], ['0.7', '3/4'], ['cat', 'cot'],
  ])('%s is wrong for %s', (typed, key) => expect(answerMatches(typed, key)).toBe(false));
  it('a question asking for the simplest form wants it in lowest terms', () => {
    const q = 'Simplify 6/12';
    expect(asksSimplest(q)).toBe(true);
    expect(answerMatches('1/2', '1/2', q)).toBe(true);
    expect(answerMatches('6/12', '1/2', q)).toBe(false);
    expect(answerMatches('0.5', '1/2', q)).toBe(false);
    expect(answerMatches('6/12', '1/2', 'How much is half?')).toBe(true);
  });
  it('lists alternatives with |', () => expect(acceptedAnswers(' 3/4 | 0.75 || three quarters ')).toEqual(['3/4', '0.75', 'three quarters']));
});
