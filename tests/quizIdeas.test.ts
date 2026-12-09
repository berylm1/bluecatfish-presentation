import { describe, expect, it } from 'vitest';
import { ideaScores, quizAnswers, quizKey } from '@/lib/canvas/quizIdeas';

const ev = (session: string, q: string, right: boolean) => ({ session_id: session, event_type: 'tutor_decision', value: { action: 'quiz_answer', q, right } });

describe('the quiz, idea by idea', () => {
  it('one answer per learner and question: their first (rows come newest first)', () => {
    const rows = [ev('a', 'What is speed?', true), ev('a', 'What is speed?', false), ev('b', 'What is speed?', true),
      { session_id: 'c', event_type: 'tutor_decision', value: { action: 'quiz_done', right: 2 } }, { session_id: 'd', event_type: 'step_start', value: null }];
    expect(quizAnswers(rows)).toEqual([{ session: 'b', q: 'What is speed?', right: true }, { session: 'a', q: 'What is speed?', right: false }]);
  });
  it('ignores answers that aren’t well formed', () => {
    expect(quizAnswers([{ session_id: 'a', event_type: 'tutor_decision', value: { action: 'quiz_answer', q: 5, right: 'yes' } }])).toEqual([]);
  });
  it('scores each idea, weakest first, with its questions worst first', () => {
    const answers = quizAnswers([ev('a', 'Q1', true), ev('b', 'Q1', true), ev('a', 'Q2', false), ev('b', 'Q2', true), ev('a', 'Q3', false), ev('b', 'Q9', false)]);
    const ideas = [{ id: 'i1', name: 'Speed', slide: 's1' }, { id: 'i2', name: 'Graphs', slide: 's4' }];
    const scores = ideaScores(answers, ideas, { Q1: 'i1', Q2: 'i2', Q3: 'i2', Q9: 'nowhere' });
    expect(scores.map((s) => [s.id, s.right, s.answers, s.learners])).toEqual([['i2', 1, 3, 2], ['i1', 2, 2, 2]]);
    expect(scores[0].questions[0]).toEqual(['Q3', 0, 1]);
  });
  it('a question is known by its first 120 characters, as recorded', () => {
    expect(quizKey(`${'x'.repeat(130)}`)).toHaveLength(120);
    expect(quizKey(' a  b ')).toBe('a b');
  });
});
