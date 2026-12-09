import { describe, expect, it } from 'vitest';
import { newLessonId } from '@/lib/canvas/lessons';
import { csvCell } from '@/lib/csv';

describe('newLessonId', () => {
  const taken = new Set(['blue-catfish', 'japan-through-time', 'lesson-blue-catfish-spanish']);
  it('is made from the name', () => expect(newLessonId('Fractions!', taken)).toBe('fractions'));
  it('is never one already taken', () => expect(newLessonId('Japan Through Time', taken)).toBe('japan-through-time-2'));
  it("is never in the blue catfish lesson's family, or the sample", () => {
    expect(newLessonId('Blue Catfish (Spanish)', taken)).toBe('lesson-blue-catfish-spanish-2');
    expect(newLessonId('Blue catfish facts', taken)).toBe('lesson-blue-catfish-facts');
    expect(newLessonId('Sample', taken)).toBe('lesson-sample');
  });
  it('a name with no Latin letters still gets an id', () => expect(newLessonId('日本の歴史', taken)).toBe('lesson'));
});

describe('csvCell (the learner results spreadsheet)', () => {
  it.each([
    ['=HYPERLINK("http://x")', `"'=HYPERLINK(""http://x"")"`], ['+1', "'+1"], ['-cmd', "'-cmd"], ['@SUM(A1)', "'@SUM(A1)"],
    ['plain', 'plain'], ['a, b', '"a, b"'], ['line\nbreak', '"line\nbreak"'],
  ])('%s → %s', (v, want) => expect(csvCell(v)).toBe(want));
  it('numbers, even negative ones, stay numbers', () => { expect(csvCell(-3)).toBe('-3'); expect(csvCell(12)).toBe('12'); });
  it('nothing is an empty cell', () => { expect(csvCell(null)).toBe(''); expect(csvCell(undefined)).toBe(''); });
});
