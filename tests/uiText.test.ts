import { afterEach, describe, expect, it } from 'vitest';
import { UI_STRINGS, cleanUiText, isEnglish, setUiText, t, uiStringsKey } from '@/lib/uiText';
import { needsUi } from '@/lib/canvas/aiFields';
import type { Deck } from '@/lib/canvas/types';

afterEach(() => setUiText(null));

describe('t: the words on the lesson page', () => {
  it('an English lesson shows them as written', () => {
    expect(t('Start Lesson')).toBe('Start Lesson');
    expect(t('Slide {n} of {total}', { n: 3, total: 25 })).toBe('Slide 3 of 25');
  });
  it("another language shows the lesson's copy, filled in", () => {
    setUiText({ 'Start Lesson': 'Empezar la lección', 'Slide {n} of {total}': 'Diapositiva {n} de {total}' });
    expect(t('Start Lesson')).toBe('Empezar la lección');
    expect(t('Slide {n} of {total}', { n: 3, total: 25 })).toBe('Diapositiva 3 de 25');
    expect(t('Next')).toBe('Next');   // (missing from the copy: English)
  });
  it('the list has no word twice', () => expect(new Set(UI_STRINGS).size).toBe(UI_STRINGS.length));
});

describe('cleanUiText: what is kept of a translation', () => {
  it('only known words, with the same {placeholders}, not too long', () => {
    const kept = cleanUiText({
      'Start Lesson': 'Empezar', 'Slide {n} of {total}': 'Diapositiva {n} de {totales}', 'Not a word we use': 'x',
      Next: 'a'.repeat(400), Back: '  Atrás ', Send: 42,
    });
    expect(kept).toEqual({ 'Start Lesson': 'Empezar', Back: 'Atrás' });
  });
  it('junk is nothing', () => { expect(cleanUiText('junk')).toEqual({}); expect(cleanUiText(null)).toEqual({}); });
});

describe('needsUi: when a lesson needs its copy made', () => {
  const deck = (language?: string, ui?: Deck['ui']): Deck => ({ lessonId: 'x', title: 'X', source: 'hand', slides: [], profile: language ? { language } : undefined, ui });
  it('never for English', () => { expect(needsUi(deck())).toBeNull(); expect(needsUi(deck('English'))).toBeNull(); expect(isEnglish('en-GB')).toBe(true); });
  it('for another language with no copy, or an old one', () => {
    expect(needsUi(deck('Spanish'))).toBe('Spanish');
    expect(needsUi(deck('Spanish', { language: 'French', from: uiStringsKey(), text: {} }))).toBe('Spanish');
    expect(needsUi(deck('Spanish', { language: 'Spanish', from: 'old', text: {} }))).toBe('Spanish');
    expect(needsUi(deck('Spanish', { language: 'Spanish', from: uiStringsKey(), text: {} }))).toBeNull();
  });
});

describe('spoken lines (tr) and the AI told the lesson language', () => {
  it('a line in the list is said in the lesson language; any other line as it is', async () => {
    const { tr } = await import('@/lib/uiText');
    setUiText({ 'Nice work!': '¡Buen trabajo!' });
    expect(tr('Nice work!')).toBe('¡Buen trabajo!');
    expect(tr('Something the AI wrote')).toBe('Something the AI wrote');
    setUiText(null);
    expect(tr('Nice work!')).toBe('Nice work!');
  });
  it('a lesson not in English: the AI is told to write in its language; English: nothing added', async () => {
    const { inLessonLanguage } = await import('@/lib/canvas/ai');
    const body = JSON.stringify({ messages: [{ role: 'system', content: 'Write a caption.' }, { role: 'user', content: 'x' }] });
    expect(JSON.parse(inLessonLanguage(body, 'Spanish')).messages[0].content).toContain('The lesson is in Spanish');
    expect(inLessonLanguage(body, 'English')).toBe(body);
    expect(inLessonLanguage('not json', 'Spanish')).toBe('not json');
  });
  it('an answer that may be in the learner’s own language keeps that exception', async () => {
    const { inLessonLanguage, THEIR_LANGUAGE_RULE } = await import('@/lib/canvas/ai');
    const body = JSON.stringify({ messages: [{ role: 'system', content: `Rules. ${THEIR_LANGUAGE_RULE}` }, { role: 'user', content: 'x' }] });
    const out = JSON.parse(inLessonLanguage(body, 'Spanish')).messages[0].content as string;
    expect(out).toContain('except a reply to a learner who wrote in another language');
    expect(out).not.toContain('every word a learner will see or hear');
  });
});
