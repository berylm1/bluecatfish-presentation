import { describe, expect, it } from 'vitest';
import { bySlide, groupsOf, learnerQuestions, questionKey, sameWords } from '@/lib/canvas/askedQuestions';

const q = (session: string, slide: string, question: string, extra: Record<string, unknown> = {}) =>
  ({ session_id: session, event_type: 'tutor_question', value: { lesson: 'x', slide, question, ...extra } });

describe('what learners asked', () => {
  it('compares questions without case, punctuation or spacing, in any alphabet', () => {
    expect(questionKey('  What is SPEED?? ')).toBe('what is speed');
    expect(questionKey('¿Qué es la velocidad?')).toBe('qué es la velocidad');
    expect(questionKey('速さとは？')).toBe('速さとは');
  });
  it('keeps the learners’ own questions, one per learner, slide and question', () => {
    const rows = [
      q('a', 's1', 'What is speed?'), q('a', 's1', 'what is speed'),   // the same learner again: once
      q('b', 's1', 'What is speed?'),
      q('c', 's1', 'Why do fish swim?', { asker: 'Maya' }),           // a classmate's: not a learner's
      q('d', 's1', '?'),                                                // nothing in it
      { session_id: 'e', event_type: 'step_start', value: { slide: 's1' } },
    ];
    expect(learnerQuestions(rows).map((a) => `${a.session}:${a.question}`)).toEqual(['a:What is speed?', 'b:What is speed?']);
  });
  it('leaves out questions already handled (dismissed or fixed)', () => {
    expect(learnerQuestions([q('a', 's1', 'What is speed?')], ['what is speed'])).toEqual([]);
  });
  it('only slides where enough different learners asked', () => {
    const asked = learnerQuestions([q('a', 's1', 'A one?'), q('a', 's1', 'A two?'), q('a', 's1', 'A three?'), q('b', 's2', 'Why B?'), q('c', 's2', 'Why C?'), q('d', 's2', 'Why D?')]);
    expect([...bySlide(asked, 3).keys()]).toEqual(['s2']);
  });
  it('a group counts different learners, and needs enough of them', () => {
    const list = learnerQuestions([q('a', 's1', 'What is average speed?'), q('b', 's1', 'what does average mean'), q('b', 's1', 'average??'), q('c', 's1', 'Is it fast?')]);
    const groups = groupsOf('s1', list, [{ label: 'what “average speed” means', items: [0, 1, 2] }, { label: 'fast', items: [3] }], 2);
    expect(groups).toHaveLength(1);
    expect(groups[0].learners).toBe(2);
    expect(groups[0].keys).toEqual(['what is average speed', 'what does average mean', 'average']);
    expect(groupsOf('s1', list, [{ label: 'x', items: [0, 1, 2] }], 3)).toEqual([]);
  });
  it('ignores positions out of range or used twice', () => {
    const list = learnerQuestions([q('a', 's1', 'One?'), q('b', 's1', 'Two?')]);
    const groups = groupsOf('s1', list, [{ label: 'x', items: [0, 1, 7, -1] }, { label: 'y', items: [0, 1] }], 2);
    expect(groups).toHaveLength(1);
    expect(groups[0].label).toBe('x');
  });
  it('without the AI, the same words are the same question', () => {
    const list = learnerQuestions([q('a', 's1', 'What is speed?'), q('b', 's1', 'what is speed'), q('c', 's1', 'Other?')]);
    expect(groupsOf('s1', list, sameWords(list), 2).map((g) => g.learners)).toEqual([2]);
  });
});
