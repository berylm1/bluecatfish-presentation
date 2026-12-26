import { describe, expect, it } from 'vitest';
import { lessonMap, mapStates } from '@/lib/canvas/lessonMap';
import { ASKS_BACK, MAP_WANTED } from '@/lib/lesson/heard';
import type { Deck, Slide } from '@/lib/canvas/types';

const s = (id: string, topic: string, title: string): Slide => ({ id, topic, elements: [{ id: `${id}t`, type: 'text', style: 'title', text: title, x: 0, y: 0, w: 50, h: 10 }] } as unknown as Slide);
const slides = [s('a', 'Food', 'Food'), s('b', 'Food', 'Crabs'), s('c', 'Food', 'Clams'), s('d', 'Size', 'How big'), s('e', 'Size', 'How old')];
const idea = (id: string, name: string, slide: string) => ({ id, name, means: 'x', slide, needs: [] });
const deck = (ideas: ReturnType<typeof idea>[] = [], off = false): Deck => ({ lessonId: 'x', title: 'X', slides, source: 'hand', concepts: { ideas, questions: {}, off } } as unknown as Deck);

describe('the learner’s map', () => {
  it('puts each idea under its topic, in the lesson’s order; one on a slide that’s gone is left out', () => {
    const m = lessonMap(deck([idea('2', 'Clams', 'c'), idea('1', 'Eats crabs', 'a'), idea('3', 'Lost', 'zz'), idea('4', 'Grows big', 'd')]));
    expect(m.map((t) => [t.name, t.stops.map((x) => x.name)])).toEqual([['Food', ['Eats crabs', 'Clams']], ['Size', ['Grows big']]]);
  });
  it('without ideas: the slides’ titles, not the topic’s name again', () => {
    for (const d of [deck(), deck([idea('1', 'Eats crabs', 'a')], true)]) expect(lessonMap(d).map((t) => t.stops.map((x) => x.name))).toEqual([['Crabs', 'Clams'], ['How big', 'How old']]);
  });
  const m = lessonMap(deck([idea('1', 'One', 'a'), idea('2', 'Two', 'c'), idea('3', 'Three', 'c'), idea('4', 'Four', 'd'), idea('5', 'Five', 'e')]));
  const at = (i: number, far = i, finished = false) => Object.fromEntries(mapStates(m, i, far, finished));
  it('ticks what’s done and lights what’s being taught (a slide with no idea: the one before it)', () => {
    expect(at(0)).toEqual({ 1: 'here', 2: 'ahead', 3: 'ahead', 4: 'ahead', 5: 'ahead' });
    expect(at(1)).toEqual({ 1: 'here', 2: 'ahead', 3: 'ahead', 4: 'ahead', 5: 'ahead' });
    expect(at(2)).toEqual({ 1: 'done', 2: 'here', 3: 'here', 4: 'ahead', 5: 'ahead' });
  });
  it('gone back: what was done stays ticked, and how far they got is marked', () => expect(at(0, 3)).toEqual({ 1: 'here', 2: 'done', 3: 'done', 4: 'reached', 5: 'ahead' }));
  it('finished: all of it', () => expect(new Set(Object.values(at(4, 4, true)))).toEqual(new Set(['done'])));
});

describe('asking for the map', () => {
  it.each(['where am I?', 'Um, where are we now?', 'show me the map', 'can you show me the map please', 'map', 'Open the lesson map.'])('%s', (x) => expect(MAP_WANTED.test(x)).toBe(true));
  it.each(['where do catfish live?', 'what does the map on this slide show?', 'where am I wrong?', 'show me the map of Japan in 1603', 'who made the map'])('not: %s', (x) => expect(MAP_WANTED.test(x)).toBe(false));
});

describe('while a guess is waited for', () => {
  it.each(['What is a shogun?', 'why did they do that?', 'um, can you say that again please?', 'How big do they get?'])('a question of their own: %s', (x) => expect(ASKS_BACK.test(x)).toBe(true));
  it.each(['the shogun?', 'is it the farmers?', 'what about rice?', 'how about 50 pounds?', 'maybe fish', 'why?', 'whatever the emperor said'])('a guess: %s', (x) => expect(ASKS_BACK.test(x)).toBe(false));
});
