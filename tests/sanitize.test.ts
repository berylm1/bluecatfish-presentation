import { describe, expect, it } from 'vitest';
import { compact, safeUrl, sanitizeDeck, shortText } from '@/lib/canvas/sanitize';
import type { ActivityElement, ChartElement, DiagramElement, ImageElement, TextElement } from '@/lib/canvas/types';

// Every lesson saved from the editor goes through sanitizeDeck: only known fields, sizes capped, nothing that runs
const deckWith = (elements: unknown[], extra: Record<string, unknown> = {}) =>
  sanitizeDeck({ title: 'T', slides: [{ id: 's1', elements }], ...extra }, 'test-lesson', 'hand');

describe('safeUrl', () => {
  it.each(['https://example.com/a.png', '/canvas-sample/plant.svg'])('keeps %s', (u) => expect(safeUrl(u)).toBe(u));
  it.each(['javascript:alert(1)', 'http://example.com/a.png', '//evil.example/x.png', 'data:text/html,<script>', 'https://x.com/a b.png', 'https://x.com/"onerror=', 42, null])(
    'drops %s', (u) => expect(safeUrl(u)).toBeUndefined());
});

describe('sanitizeDeck', () => {
  it('needs slides', () => expect(() => sanitizeDeck({ title: 'x' }, 'l', 'hand')).toThrow());
  it('drops unknown element types and pictures with unsafe addresses', () => {
    const d = deckWith([{ type: 'script', text: 'x' }, { type: 'image', src: 'javascript:alert(1)' }, { type: 'text', text: 'hi' }]);
    expect(d.slides[0].elements.map((e) => e.type)).toEqual(['text']);
  });
  it('keeps text as text (no HTML is ever made from it) and caps its length', () => {
    const el = deckWith([{ type: 'text', text: '<img src=x onerror=alert(1)>' + 'a'.repeat(5000) }]).slides[0].elements[0] as TextElement;
    expect(el.text.startsWith('<img src=x onerror=alert(1)>')).toBe(true);
    expect(el.text.length).toBeLessThanOrEqual(2000);
  });
  it('keeps boxes on the slide', () => {
    const el = deckWith([{ type: 'text', text: 'x', x: 95, y: -10, w: 30, h: 500 }]).slides[0].elements[0];
    expect(el.x + el.w).toBeLessThanOrEqual(100);
    expect(el.y).toBeGreaterThanOrEqual(0);
    expect(el.h).toBeLessThanOrEqual(100);
  });
  it('gives elements on one slide different ids', () => {
    const els = deckWith([{ id: 'a', type: 'text', text: '1' }, { id: 'a', type: 'text', text: '2' }]).slides[0].elements;
    expect(new Set(els.map((e) => e.id)).size).toBe(2);
  });
  it('keeps only real colours', () => {
    const [chart, diagram] = deckWith([
      { type: 'chart', bars: [{ label: 'A', value: 1, color: 'red;background:url(x)' }], colors: ['#7c3aed', 'expression(alert(1))', '#ABCDEF'] },
      { type: 'diagram', kind: 'compare', items: [{ label: 'a', detail: 'b' }], colors: ['#000', '#123456'] },
    ]).slides[0].elements as [ChartElement, DiagramElement];
    expect(chart.bars[0].color).toBeUndefined();
    expect(chart.colors).toEqual(['#7c3aed', '', '#abcdef']);
    expect(diagram.colors).toEqual(['', '#123456']);
  });
  it('knows the hands-on kinds, and drops an unknown one', () => {
    const els = deckWith([{ type: 'activity', kind: 'match', items: [{ text: 'a', back: 'b' }] }, { type: 'activity', kind: 'eval' }]).slides[0].elements;
    expect(els).toHaveLength(1);
    expect((els[0] as ActivityElement).kind).toBe('match');
  });
  it('keeps a picture credit link only when it is https', () => {
    const [a, b] = deckWith([
      { type: 'image', src: 'https://x.org/a.png', credit: 'Jane', creditUrl: 'javascript:alert(1)' },
      { type: 'image', src: 'https://x.org/b.png', credit: 'Jane', creditUrl: 'https://commons.wikimedia.org/wiki/File:B.png' },
    ]).slides[0].elements as ImageElement[];
    expect(a.creditUrl).toBeUndefined();
    expect(b.creditUrl).toBe('https://commons.wikimedia.org/wiki/File:B.png');
  });
  it('keeps the cover as a slide called "cover", an emptied one too', () => {
    const d = deckWith([], { cover: { id: 'whatever', elements: [{ type: 'text', text: 'Cover title' }], helper: { elements: [{ type: 'text', text: 'x' }] } } });
    expect(d.cover?.id).toBe('cover');
    expect(d.cover?.helper).toBeUndefined();
    expect(deckWith([], { cover: { elements: [] } }).cover?.elements).toEqual([]);
    expect(deckWith([], { cover: 'nope' }).cover).toBeUndefined();
  });
  it('compact drops what is undefined', () => expect(compact({ a: 1, b: undefined })).toEqual({ a: 1 }));
});

describe('questions the editor dealt with (Learner stats)', () => {
  it('are kept as compared (no case or punctuation), once each, and junk is dropped', () => {
    const d = sanitizeDeck({ title: 'T', slides: [{ id: 's1', elements: [] }], questionsHandled: ['What is SPEED?', 'what is speed', 42, '?', '<b>x</b> y'] }, 'test-lesson', 'hand');
    expect(d.questionsHandled).toEqual(['what is speed', 'b x b y']);
  });
  it('none: not in the lesson', () => {
    expect(sanitizeDeck({ title: 'T', slides: [{ id: 's1', elements: [] }] }, 'test-lesson', 'hand').questionsHandled).toBeUndefined();
  });
});

describe('shortText', () => {
  it('leaves short text alone and cuts long text at a word', () => {
    expect(shortText('Cloud droplets join together', 60)).toBe('Cloud droplets join together');
    const cut = shortText('Air temperature affects whether they fall as rain, snow, sleet or hail', 60)!;
    expect(cut).toBe('Air temperature affects whether they fall as rain, snow…');
    expect(cut.length).toBeLessThanOrEqual(60);
    expect(shortText(cut, 60)).toBe(cut);   // (the same again on the next save)
  });
});
