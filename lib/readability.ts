/*
 * How hard the words are to follow, for Lesson review: sentences too long to follow by ear, and roughly the school grade
 * the words read like (Flesch-Kincaid: from the length of sentences and words; made for English, so only English lessons
 * show it). A rough guide, never a verdict: a needed word like "Mississippi" counts as hard.
 */

/** A text's sentences (a decimal point or "Dr." doesn't end one) */
export const sentencesOf = (text: string): string[] =>
  (text.replace(/\s+/g, ' ').trim().replace(/\b(Dr|Mr|Mrs|Ms|St|vs|etc|e\.g|i\.e)\./gi, (m) => m.replace(/\./g, '\u0001'))
    .match(/[^.!?。！？।؟]+(?:[.!?](?=\d)[^.!?。！？।؟]*)*[.!?。！？।؟]*["”’)」』]*/g) ?? []).map((s) => s.replace(/\u0001/g, '.').trim()).filter((s) => /\p{L}/u.test(s));
/** …and its words. Chinese, Japanese and Thai don't put spaces between them: the browser's own dictionary finds them */
const UNSPACED = /[\u3040-\u30ff\u3400-\u9fff\u0e00-\u0eff]/;
export const wordsOf = (text: string): string[] =>
  UNSPACED.test(text) ? [...new Intl.Segmenter(undefined, { granularity: 'word' }).segment(text)].filter((s) => s.isWordLike).map((s) => s.segment)
    : text.match(/[\p{L}\p{N}\p{M}]+(?:[’'-][\p{L}\p{N}\p{M}]+)*/gu) ?? [];

/** Syllables in an English word, near enough: its groups of vowels, a silent e not counted */
export function syllables(word: string): number {
  const w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!w) return 1;
  const groups = w.replace(/(?:[^laeiouy]es|[^td]ed|[^laeiouy]e)$/, (m) => m[0]).match(/[aeiouy]+/g);
  return Math.max(1, groups?.length ?? 1);
}

/** The US school grade the words read like, or null when there's too little to go by */
export function gradeLevel(text: string): number | null {
  const s = sentencesOf(text).length, w = wordsOf(text);
  if (w.length < 30 || !s) return null;
  return Math.max(1, Math.round(0.39 * (w.length / s) + 11.8 * (w.reduce((n, x) => n + syllables(x), 0) / w.length) - 15.59));
}
