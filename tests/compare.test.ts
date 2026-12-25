import { describe, expect, it } from 'vitest';
import { compare, peopleNeeded, t975 } from '@/lib/study/compare';
import { gradeLevel, sentencesOf, syllables, wordsOf } from '@/lib/readability';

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
  it('how many people a study needs (as G*Power says)', () => { expect([0.2, 0.5, 0.8].map(peopleNeeded)).toEqual([394, 64, 26]); });
  it('says nothing about too few people, or when nobody differs', () => {
    expect(compare([1, 2, 3, 4], [1, 2, 3, 4, 5])).toBeNull();
    expect(compare([2, 2, 2, 2, 2], [3, 3, 3, 3, 3])).toBeNull();
  });
});

describe('how hard the words are', () => {
  it('finds the sentences', () => {
    expect(sentencesOf('They weigh 2.5 pounds. Dr. Lee said “wow!” Is it big?')).toEqual(['They weigh 2.5 pounds.', 'Dr. Lee said “wow!”', 'Is it big?']);
    expect(sentencesOf('   ')).toEqual([]);
    expect(sentencesOf('蓝鲶鱼很大。它们吃螃蟹。')).toHaveLength(2); expect(sentencesOf('यह मछली है। यह बड़ी है।')).toHaveLength(2);
    expect(wordsOf('यह बड़ी मछली है')).toHaveLength(4); expect(wordsOf('蓝鲶鱼吃年轻的螃蟹').length).toBeGreaterThan(3);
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
