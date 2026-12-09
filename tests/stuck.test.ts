import { describe, expect, it } from 'vitest';
import { stuckMistake } from '@/lib/canvas/stuck';

const m = (item: string, chosen = 'B', correct = 'A') => ({ item, chosen, correct });

describe('really stuck on a hands-on box (a worked example after it)', () => {
  it('never for one slip, or two', () => {
    expect(stuckMistake([])).toBeNull();
    expect(stuckMistake([m('x')])).toBeNull();
    expect(stuckMistake([m('x'), m('x')])).toBeNull();
    expect(stuckMistake([m('x'), m('y')])).toBeNull();
  });
  it('wrong on two items, three mistakes in all', () => {
    expect(stuckMistake([m('x'), m('y'), m('x', 'C')])).toEqual(m('x', 'C'));
  });
  it('the same item three times', () => {
    expect(stuckMistake([m('x', 'B'), m('x', 'C'), m('x', 'D')])).toEqual(m('x', 'D'));
  });
  it('walks through the item got wrong most', () => {
    expect(stuckMistake([m('y'), m('x'), m('x'), m('z')])?.item).toBe('x');
  });
});
