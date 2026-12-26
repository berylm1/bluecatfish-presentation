import { describe, expect, it } from 'vitest';
import { applyPatches, countTodo, fingerprint } from '@/lib/canvas/aiFields';
import { guessBasis, guessBoxes, guessFor, needsGuess } from '@/lib/canvas/guess';
import { sanitizeDeck } from '@/lib/canvas/sanitize';
import type { Deck, Slide, SlideElement, SlideGuess } from '@/lib/canvas/types';

const text = (id: string, t: string): SlideElement => ({ id, type: 'text', text: t, say: `${t} Really.`, x: 0, y: 0, w: 50, h: 10, order: 1 } as unknown as SlideElement);
const slide = (id: string, topic: string, ...els: SlideElement[]): Slide => ({ id, topic, elements: els });
const slides = (guess?: SlideGuess): Slide[] => [
  { ...slide('a1', 'Food', text('a', 'Catfish hunt at night.')), guess },
  slide('a2', 'Food', text('b', 'They eat blue crabs.')),
  slide('b1', 'Size', text('c', 'They grow big.')),
];
const deck = (guess?: SlideGuess, lessonId = 'time-quest'): Deck => ({ lessonId, title: 'X', source: 'hand', slides: slides(guess) } as unknown as Deck);
const made: SlideGuess = { ask: 'What do they eat? Take a guess.', answer: 'Blue crabs', others: ['Seaweed', 'Sand'], slide: 'a2', box: 'b' };

describe('guess first', () => {
  it('looks at the whole topic, and only that topic', () => expect(guessBoxes(slides(), 0).map((b) => b.el.id)).toEqual(['a', 'b']));
  it('asks with the answer among the ideas, and comes back after the box that says it', () => {
    const g = guessFor(slides(made), 0)!;
    expect([...g.ideas].sort()).toEqual(['Blue crabs', 'Sand', 'Seaweed']);
    expect(g.at).toBe('a2:b');
    expect(guessFor(slides(made), 0)!.ideas).toEqual(g.ideas);
  });
  it('its box is gone: after the last box of the topic', () => expect(guessFor(slides({ ...made, box: 'gone' }), 0)?.at).toBe('a2:b'));
  it('not asked when switched off, half made, or not on the topic’s first slide', () => {
    expect(guessFor(slides({ ...made, off: true }), 0)).toBeNull();
    expect(guessFor(slides({ ...made, answer: '' }), 0)).toBeNull();
    const s = slides(); s[1].guess = made;
    expect(guessFor(s, 1)).toBeNull();
  });
});

describe('the guess the AI writes on save', () => {
  it('one a topic; none for Blue Catfish, or one switched off, or a person’s own', () => {
    expect([0, 1, 2].map((i) => needsGuess(deck(), i))).toEqual([true, false, true]);
    expect(countTodo(deck()).guesses).toBe(2);
    expect(needsGuess(deck(undefined, 'blue-catfish'), 0)).toBe(false);
    expect(needsGuess(deck(undefined, 'blue-catfish-study'), 0)).toBe(false);
    expect(needsGuess(deck({ off: true }), 0)).toBe(false);
    expect(needsGuess(deck(made), 0)).toBe(false);
  });
  it('written again only when the topic changes; nothing worth guessing is remembered', () => {
    const d = deck();
    const from = fingerprint(guessBasis(d.slides, 0));
    expect(applyPatches(d, [{ slideId: 'a1', kind: 'guess', guess: { byAI: true, from } }])).toBe(1);
    expect(needsGuess(d, 0)).toBe(false);
    (d.slides[1].elements[0] as { say: string }).say = 'They eat almost anything.';
    expect(needsGuess(d, 0)).toBe(true);
    expect(applyPatches(d, [{ slideId: 'a1', kind: 'guess', guess: { ...made, byAI: true, from } }])).toBe(0);   // (for the topic as it was)
  });
  it('never over a person’s', () => {
    const d = deck(made);
    expect(applyPatches(d, [{ slideId: 'a1', kind: 'guess', guess: { ...made, ask: 'Other?', byAI: true, from: fingerprint(guessBasis(d.slides, 0)) } }])).toBe(0);
    expect(d.slides[0].guess?.ask).toBe(made.ask);
  });
  it('is kept when the lesson is stored, and nothing else with it', () => {
    const out = sanitizeDeck({ ...deck({ ...made, extra: 'x' } as SlideGuess) }, 'time-quest', 'hand') as Deck;
    expect(out.slides[0].guess).toMatchObject(made);
    expect(out.slides[0].guess).not.toHaveProperty('extra');
    expect(out.slides[1].guess).toBeUndefined();
  });
});
