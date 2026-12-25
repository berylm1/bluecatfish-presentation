import { describe, expect, it } from 'vitest';
import { compare, t975 } from '@/lib/study/compare';
import { gradeLevel, sentencesOf, syllables } from '@/lib/readability';

describe('two groups compared', () => {
  it('t’s 97.5% point matches the printed tables', () => {
    for (const [df, t] of [[5, 2.571], [8, 2.306], [10, 2.228], [20, 2.086], [30, 2.042], [100, 1.984]]) expect(t975(df)).toBeCloseTo(t, 1.9);
  });
  it('the difference, its range and its size (checked by hand)', () => {
    // means 3 and 5, variance 2.5 each: se = 1, df = 8
    const c = compare([1, 2, 3, 4, 5], [3, 4, 5, 6, 7])!;
    expect(c.diff).toBeCloseTo(2); expect(c.low).toBeCloseTo(2 - 2.306, 1); expect(c.high).toBeCloseTo(2 + 2.306, 1);
    expect(c.g).toBeCloseTo((2 / Math.sqrt(2.5)) * (1 - 3 / 31), 3);
  });
  it('says nothing about too few people, and copes with everyone the same', () => {
    expect(compare([1, 2, 3, 4], [1, 2, 3, 4, 5])).toBeNull();
    expect(compare([3, 3, 3, 3, 3], [3, 3, 3, 3, 3])).toMatchObject({ diff: 0, low: 0, high: 0, g: null });
  });
});

describe('how hard the words are', () => {
  it('finds the sentences', () => {
    expect(sentencesOf('They weigh 2.5 pounds. Dr. Lee said “wow!” Is it big?')).toEqual(['They weigh 2.5 pounds.', 'Dr. Lee said “wow!”', 'Is it big?']);
    expect(sentencesOf('   ')).toEqual([]);
  });
  it('counts syllables near enough', () => {
    expect(['fish', 'catfish', 'bake', 'Mississippi', 'invasive', 'the'].map(syllables)).toEqual([1, 2, 1, 4, 3, 1]);
  });
  it('simple words read younger than hard ones', () => {
    const easy = 'The cat sat on the mat. The dog ran to the park. We like to play with the red ball. It is fun to run and jump in the sun with you.';
    const hard = 'Environmental organizations consistently demonstrate extraordinary determination regarding sustainability considerations, notwithstanding considerable institutional complications, because international collaboration necessitates comprehensive communication between governmental authorities, independent researchers, multidisciplinary investigators, commercial representatives, philanthropic organizations and residential communities.';
    expect(gradeLevel(easy)!).toBeLessThan(4); expect(gradeLevel(hard)!).toBeGreaterThan(12); expect(gradeLevel('Hello there.')).toBeNull();
  });
});
