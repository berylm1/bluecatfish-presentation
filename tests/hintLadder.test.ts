import { afterEach, describe, expect, it } from 'vitest';
import { HINT_KINDS, readyHints, rung, tellsAnswer, type HintAsk } from '@/lib/canvas/hintLadder';
import { featureOn, sanitizeProfile } from '@/lib/canvas/profile';
import { HINT_WANTED } from '@/lib/lesson/heard';
import { stuckMistake } from '@/lib/canvas/stuck';
import { setUiText, UI_STRINGS } from '@/lib/uiText';

afterEach(() => setUiText(null));
const ask = (o: Partial<HintAsk>): HintAsk => ({ kind: 'sort', item: 'Rice', correct: 'Farmed', prompt: '', tried: [], choices: ['Farmed', 'Hunted'], ...o });

describe('the hint ladder', () => {
  it('small, then bigger, then explained', () => {
    expect([1, 2, 3, 4].map(rung)).toEqual(['small', 'big', 'explain', 'explain']);
  });
  it('a hint that says the answer is caught', () => {
    expect(tellsAnswer('Rice is farmed in wet fields.', ask({}))).toBe(true);
    expect(tellsAnswer('Would you hunt it, or grow it?', ask({}))).toBe(false);
    expect(tellsAnswer('Is it farmed or hunted?', ask({}))).toBe(false);   // (both named: not given away)
    expect(tellsAnswer('Next, plant the seeds.', ask({ kind: 'order', item: 'Plant the seeds', correct: 'Plant the seeds', choices: [] }))).toBe(true);
    expect(tellsAnswer('It is a warrior.', ask({ kind: 'match', correct: 'a warrior', choices: ['a warrior', 'a poet'] }))).toBe(true);
    expect(tellsAnswer('Make the bottoms the same: you get 7/8.', ask({ kind: 'answer', correct: '7/8|0.875' }))).toBe(true);
    expect(tellsAnswer('How many eighths are in 3/4?', ask({ kind: 'answer', correct: '7/8|0.875' }))).toBe(false);
    expect(tellsAnswer('Count the 7 legs.', ask({ kind: 'answer', correct: '7' }))).toBe(true);
    expect(tellsAnswer('Es una época de paz: Édo.', ask({ kind: 'blank', correct: 'édo' }))).toBe(true);
  });
  it('ready-made hints for every kind, both different, none says the answer, all translatable', () => {
    const list = new Set<string>(UI_STRINGS);
    for (const kind of HINT_KINDS) for (const tried of [[], ['Hunted']]) for (const choices of [[], ['Farmed', 'Hunted']]) {
      const a = ask({ kind, tried, choices });
      const h = readyHints(a);
      expect(h.small && h.big && h.small !== h.big, kind).toBe(true);
      expect(tellsAnswer(h.small, a) || tellsAnswer(h.big, a)).toBe(false);
      for (const s of [h.small, h.big]) expect(list.has(s.replace('Hunted', '{wrong}')), s).toBe(true);
    }
  });
  it('off for Blue Catfish and the study, on elsewhere, and kept when saved', () => {
    expect(featureOn({}, 'hintLadder', 'blue-catfish')).toBe(false);
    expect(featureOn({}, 'hintLadder', 'blue-catfish-study')).toBe(false);
    expect(featureOn({}, 'hintLadder', 'japan-through-time')).toBe(true);
    expect(sanitizeProfile({ hintLadder: false })?.hintLadder).toBe(false);
  });
  it('asking for a hint, not a question about something else', () => {
    for (const s of ['hint', 'Give me a hint please', 'can I have a clue?', 'help', 'Help me!', "I'm stuck"]) expect(HINT_WANTED.test(s), s).toBe(true);
    for (const s of ['How did rice help Japan?', 'Why did they do that?', 'next']) expect(HINT_WANTED.test(s), s).toBe(false);
  });
  it('no worked example straight after the third miss was explained', () => {
    const m = { item: 'Rice', chosen: 'Hunted', correct: 'Farmed' };
    expect(stuckMistake([m, m, m])).toEqual(m);
    expect(stuckMistake([m, m, m], 4)).toBeNull();
    expect(stuckMistake([m, m, m, m], 4)).toEqual(m);
  });
});
