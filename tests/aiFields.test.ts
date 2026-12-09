import { describe, expect, it } from 'vitest';
import { applyPatches, fingerprint, helperUseful, needsConcepts, needsHelper, slideBasis } from '@/lib/canvas/aiFields';
import type { Deck, Slide, SlideElement } from '@/lib/canvas/types';

const text = (id: string, t: string, style: 'title' | 'body' = 'body', silent = false): SlideElement => ({ id, type: 'text', text: t, style, x: 0, y: 0, w: 50, h: 10, ...(silent ? { silent: true } : {}) });
const slide = (helper?: Slide['helper']): Slide => ({ id: 's1', topic: 'T', elements: [text('t', 'A title', 'title', true), text('b', 'Blue catfish eat almost anything they find.')], helper });

describe('helpers (the "another way to see it" slides)', () => {
  it('only a title is not worth showing', () => {
    expect(helperUseful([text('t', 'Heian Culture', 'title', true)])).toBe(false);
    expect(helperUseful([text('t', 'Heian Culture', 'title', true), text('b', 'Like a library of poems.')])).toBe(true);
  });
  it('a slide with no helper gets one drafted', () => expect(needsHelper(slide())).toBe(true));
  it('an AI helper that is only a title is drafted again', () => {
    const s = slide();
    s.helper = { elements: [text('t', 'Heian Culture', 'title', true)], byAI: true, from: fingerprint(slideBasis(s)) };
    expect(needsHelper(s)).toBe(true);
  });
  it("one the AI couldn't make worth showing isn't drafted again until the slide changes", () => {
    const s = slide();
    s.helper = { elements: [], byAI: true, from: fingerprint(slideBasis(s)) };
    expect(needsHelper(s)).toBe(false);
    s.elements.push(text('c', 'A new line about crabs.'));
    expect(needsHelper(s)).toBe(true);
  });
  it('a helper switched off stays off', () => expect(needsHelper(slide({ elements: [], off: true }))).toBe(false));
});

describe('the idea map', () => {
  const deck = (lessonId: string, concepts?: Deck['concepts']): Deck => ({ lessonId, title: 'X', source: 'hand', slides: [slide(), { ...slide(), id: 's2' }], concepts });
  it('a lesson that never had one gets one', () => expect(needsConcepts(deck('time-quest'))).toBe(true));
  it("Blue Catfish keeps its own", () => expect(needsConcepts(deck('blue-catfish'))).toBe(false));
  it('a map someone emptied stays empty', () => expect(needsConcepts(deck('time-quest', { ideas: [], questions: {} }))).toBe(false));
  it('is only put in when there is still none', () => {
    const d = deck('time-quest');
    const map = { ideas: [{ id: 'c1', name: 'Hands', means: 'x', slide: 's1', needs: [] }], questions: {} };
    expect(applyPatches(d, [{ slideId: '', kind: 'concepts', concepts: map }])).toBe(1);
    expect(applyPatches(d, [{ slideId: '', kind: 'concepts', concepts: { ideas: [], questions: {} } }])).toBe(0);
    expect(d.concepts?.ideas).toHaveLength(1);
  });
});
