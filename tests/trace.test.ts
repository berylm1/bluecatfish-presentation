import { describe, expect, it } from 'vitest';
import { along, laserAt, legsFor, part, tidyPath, traceStops, REST } from '@/lib/canvas/trace';
import type { SlideElement } from '@/lib/canvas/types';

const drawing = (kind: string, items: object[], more: object = {}) => ({ id: 'd', type: 'diagram', kind, items, x: 0, y: 0, w: 50, h: 50, ...more }) as unknown as SlideElement;
const keys = (el: SlideElement, say: string) => traceStops(el, say).map((s) => s.key);

describe('which part is being named', () => {
  const periods = drawing('timeline', [{ label: 'Early communities', detail: 'Farming and fishing grew' }, { label: 'Yayoi period', detail: 'Rice farming spread' }, { label: 'Heian period', detail: 'Court literature flourished' }]);
  it('a timeline’s dates as they come up', () => {
    const say = 'Early communities lived by fishing. Later, rice farming mattered in the Yayoi period. Much later, the Heian period became known for its court.';
    const s = traceStops(periods, say);
    expect(s.map((x) => x.key)).toEqual(['0', '1', '2']);
    expect(s[1].at).toBeCloseTo(say.indexOf('Yayoi') / say.length);
  });
  it('a name in what’s written under it, when the label itself isn’t said', () =>
    expect(keys(drawing('timeline', [{ label: '794', detail: 'Heian period begins' }, { label: 'Early 11th century', detail: 'The Tale of Genji is written' }, { label: '1185', detail: 'Heian period ends' }]),
      'The Heian period lasted from 794 to 1185. In the early eleventh century, Murasaki wrote The Tale of Genji.')).toEqual(['0', '2', '1']));
  it('the mention after the part before it, not an earlier one in passing', () => {
    const say = 'A building can preserve clues. An object shows how it was made. Historians compare many clues.';
    expect(traceStops(drawing('steps', [{ label: 'Building' }, { label: 'Object' }, { label: 'Clues' }]), say)[2].at).toBeCloseTo(say.lastIndexOf('clues') / say.length);
  });
  it('fewer than two parts named: nothing', () => expect(keys(periods, 'The Yayoi period is hard to date.')).toEqual([]));
  it('whole words only: 12:00 isn’t 2:00', () => expect(keys(drawing('clock', [{ label: '2:00' }, { label: '3:00' }]), 'At 12:00 and at 13:00.')).toEqual([]));
  it('each side of a comparison', () =>
    expect(keys(drawing('compare', [{ label: 'Handwritten letter', detail: 'Digital message' }]), 'Once it was a handwritten letter. Now it is a digital message.')).toEqual(['0-0', '0-1']));
  it('a graph’s lines by name, not the word "A"', () => {
    const el = drawing('graph', [{ label: 'A', x: 0, value: 0 }, { label: '(2, 4)', x: 2, value: 4 }, { label: 'B', x: 0, value: 0 }, { label: '(2, 2)', x: 2, value: 2 }], { connect: true });
    const say = 'A graph compares them. Line A rises more steeply than line B.';
    const s = traceStops(el, say);
    expect(s.map((x) => x.key)).toEqual(['L0', 'L1']);
    expect(s[0].at).toBeCloseTo(say.indexOf('A rises') / say.length);
  });
  it('one line: along it when the words turn to it', () => {
    const el = drawing('graph', [{ label: '(0, 0)', x: 0, value: 0 }, { label: '(1, 2)', x: 1, value: 2 }], { connect: true });
    expect(traceStops(el, 'Read the axes. Then follow the points.')).toEqual([{ key: 'L0', at: 'Read the axes. Then '.length / 'Read the axes. Then follow the points.'.length }]);
    expect(traceStops({ ...el, connect: false } as SlideElement, 'Then follow the points.')).toEqual([]);
  });
  it('other languages, and signs that mean something in a pattern', () => {
    expect(keys(drawing('steps', [{ label: 'Año (1)' }, { label: 'Qué más?' }]), 'Primero el año (1), luego ¿qué más?')).toEqual(['0', '1']);
  });
});

describe('the way it goes', () => {
  const line = [{ at: 0.1, shape: [{ x: 10, y: 50 }], seconds: 0 }, { at: 0.5, shape: [{ x: 90, y: 50 }], way: [{ x: 50, y: 50 }], seconds: 0 }];
  const legs = legsFor(line, 20);
  it('is off before the first part, and there as a part is named', () => {
    expect(laserAt(legs, 1)).toBeNull();
    expect(laserAt(legs, 2)?.dot).toEqual({ x: 10, y: 50 });
    expect(laserAt(legs, 9.85)?.dot.x).toBeCloseTo(90, 0);
  });
  it('leaves a tail along the line on the way', () => {
    const l = laserAt(legs, 9.4)!;
    expect(l.dot.x).toBeGreaterThan(10); expect(l.dot.x).toBeLessThan(90);
    expect(l.tail).toHaveLength(1);
    expect(l.tail[0].every((p) => p.y === 50)).toBe(true);
  });
  it('goes out when there’s nothing to point at for a while', () => expect(laserAt(legs, 10 + REST + 1)).toBeNull());
  it('calm: the whole part at once, no tail that grows', () => {
    const l = legsFor([{ at: 0, shape: [{ x: 0, y: 0 }, { x: 10, y: 0 }], seconds: 2 }], 10);
    expect(laserAt(l, 0.2, 1, true)).toEqual(laserAt(l, 1.5, 1, true));
    expect(laserAt(l, 0.2, 1, true)!.tail[0]).toHaveLength(2);
  });
  it('never runs backwards in time, however close together the parts are', () => {
    const many = legsFor(Array.from({ length: 6 }, (_, i) => ({ at: 0.1 + i * 0.01, shape: [{ x: i, y: 0 }, { x: i + 1, y: 0 }], seconds: 1.5 })), 10);
    for (let i = 1; i < many.length; i++) expect(many[i].t0).toBeGreaterThanOrEqual(many[i - 1].t1 - 1e-9);
    for (const l of many) expect(l.t1).toBeGreaterThanOrEqual(l.t0);
  });
  it('the tail keeps the corners of its way', () => {
    const corner = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }];
    expect(part(corner, 0.25, 0.75)).toEqual([{ x: 5, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 5 }]);
    expect(part(corner, 0, 1)).toEqual(corner);
    expect(part([{ x: 3, y: 3 }, { x: 3, y: 3 }], 0, 1)).toEqual([{ x: 3, y: 3 }]);
  });
  it('goes by length, not by point', () => expect(along([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 10, y: 0 }], 0.5).x).toBeCloseTo(5));
  it('a hand-drawn line keeps its corners and few points', () => {
    const drawn = [...Array.from({ length: 100 }, (_, i) => ({ x: i / 2, y: 10 })), ...Array.from({ length: 100 }, (_, i) => ({ x: 50, y: 10 + i / 2 }))];
    const t = tidyPath(drawn);
    expect(t.length).toBeLessThanOrEqual(4);
    expect(t.some((p) => p.x > 49 && p.y < 11)).toBe(true);
    expect(tidyPath(Array.from({ length: 400 }, (_, i) => ({ x: 50 + 40 * Math.sin(i), y: 50 + 40 * Math.cos(i * 1.7) }))).length).toBeLessThanOrEqual(24);
  });
});
