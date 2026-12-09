import { describe, expect, it } from 'vitest';
import { BLUE_CATFISH, explainsToFinn, featureOn, placeholders, profileOf, sanitizeProfile } from '@/lib/canvas/profile';
import { coverOf, defaultCover } from '@/lib/canvas/cover';
import type { Slide } from '@/lib/canvas/types';

describe('placeholders (what the AI is told about the learners)', () => {
  it('Blue Catfish is as it always was', () => {
    const p = placeholders(BLUE_CATFISH);
    expect(p.ages).toBe('10 to 14');
    expect(p.kidAge).toBe('12');
  });
  it('a range to 99 is everyone, or adults', () => {
    expect(placeholders({ ...BLUE_CATFISH, ageMin: 6, ageMax: 99 }).ages).toBe('6 and older (everyone)');
    expect(placeholders({ ...BLUE_CATFISH, ageMin: 18, ageMax: 99 }).ages).toBe('18 and older (adults)');
  });
  it('the classmates are never much older than the youngest learner', () => {
    expect(placeholders({ ...BLUE_CATFISH, ageMin: 18, ageMax: 99 }).kidAge).toBe('22');
    expect(placeholders({ ...BLUE_CATFISH, ageMin: 8, ageMax: 12 }).kidAge).toBe('10');
  });
});

describe('sanitizeProfile', () => {
  it('keeps only https links for sources and "Learn more"', () => {
    const p = sanitizeProfile({ sources: [{ title: 'A', url: 'javascript:alert(1)' }, { title: 'B', url: 'https://example.org/b' }], learnMore: { label: 'x', url: 'http://example.org' } });
    expect(p?.sources?.map((s) => s.title)).toEqual(['B']);
    expect(p?.learnMore).toBeUndefined();
  });
  it('is undefined for junk', () => expect(sanitizeProfile('junk')).toBeUndefined());
});

describe('the cover', () => {
  const slides: Slide[] = [{ id: 's1', elements: [{ id: 'p', type: 'image', src: 'https://x.org/clock.png', alt: 'A clock', x: 0, y: 0, w: 10, h: 10 }] }];
  it("Blue Catfish's is what the home page was", () => {
    const c = defaultCover({ lessonId: 'blue-catfish', title: 'Blue Catfish', slides: [] });
    expect(c.id).toBe('cover');
    expect(c.elements.map((e) => (e.type === 'text' ? e.text : e.type))).toEqual(['image', 'A LESSON WITH PROFESSOR MARINE', 'Meet the Blue Catfish', expect.stringContaining('Chesapeake Bay')]);
  });
  it("another lesson's is made from its name, its line and its first picture", () => {
    const c = defaultCover({ lessonId: 'time-quest', title: 'Time Quest', profile: { title: 'Time Quest', pitch: 'Read clocks.', teacher: { name: 'Ms. Rivera', signOff: '' } }, slides });
    const texts = c.elements.flatMap((e) => (e.type === 'text' ? [e.text] : []));
    expect(texts).toEqual(['A LESSON WITH MS. RIVERA', 'Time Quest', 'Read clocks.']);
    expect(c.elements.find((e) => e.type === 'image')).toMatchObject({ src: 'https://x.org/clock.png' });
  });
  it('a cover someone made, even an emptied one, is kept', () => {
    const own: Slide = { id: 'cover', elements: [] };
    expect(coverOf({ lessonId: 'x', title: 'X', slides, cover: own })).toBe(own);
    expect(coverOf({ lessonId: 'x', title: 'X', slides }).elements.length).toBeGreaterThan(0);
  });
  it('profileOf: Blue Catfish by its id', () => expect(profileOf({ lessonId: 'blue-catfish' }).teacher.name).toBe('Professor Marine'));
});

describe('Explain it to Finn (who has it)', () => {
  it('off for Blue Catfish and its copies unless switched on', () => {
    expect(explainsToFinn({}, 'blue-catfish')).toBe(false);
    expect(explainsToFinn({}, 'blue-catfish-v2')).toBe(false);
    expect(explainsToFinn({ explainToFinn: true }, 'blue-catfish')).toBe(true);
    expect(explainsToFinn(BLUE_CATFISH, 'blue-catfish')).toBe(false);
  });
  it('on for other lessons unless switched off', () => {
    expect(explainsToFinn({}, 'japan-through-time')).toBe(true);
    expect(explainsToFinn({ explainToFinn: false }, 'japan-through-time')).toBe(false);
  });
  it('the setting is kept when a lesson is saved, and junk is dropped', () => {
    expect(sanitizeProfile({ explainToFinn: false })?.explainToFinn).toBe(false);
    expect(sanitizeProfile({ title: 'A', explainToFinn: 'yes' })?.explainToFinn).toBeUndefined();
  });
});

describe('the lesson’s own switches (guiding questions, own language)', () => {
  it('automatic: on, except for Blue Catfish; a set value wins', () => {
    expect(featureOn({}, 'guidingQuestions', 'speed-sleuths')).toBe(true);
    expect(featureOn({}, 'ownLanguage', 'blue-catfish')).toBe(false);
    expect(featureOn({ ownLanguage: true }, 'ownLanguage', 'blue-catfish')).toBe(true);
    expect(featureOn({ guidingQuestions: false }, 'guidingQuestions', 'speed-sleuths')).toBe(false);
  });
  it('kept when saved', () => {
    const p = sanitizeProfile({ title: 'A', ownLanguage: false, guidingQuestions: true, explainToFinn: 'x' });
    expect([p?.ownLanguage, p?.guidingQuestions, p?.explainToFinn]).toEqual([false, true, undefined]);
  });
});
