'use client';

import { useState, useEffect } from 'react';
import type { QuizQuestion } from '@/lib/canvas/types';
import { QUIZ_ASKED } from '@/lib/canvas/aiFields';
import { pickQuiz } from '@/components/canvas/Quiz';
import { SHOW_END_QUIZ, SPOKEN_FULL_RECAP, HARDEST_FROM_METER } from '@/lib/settings';
import { endingLine, shortRecap, meterHardest, hardestTopic, personalRecap } from '@/lib/lesson/ending';
import type { Lesson } from '@/components/lesson/hooks/useLessonSetup';
import type { Memory } from '@/components/lesson/hooks/useLessonMemory';
import type { Playback } from '@/components/lesson/hooks/usePlayback';

/**
 * The lesson's end: the quiz, then the ending said out loud.
 */
export function useLessonEnd({ lesson, now, play }: { lesson: Lesson; now: Memory; play: Playback }) {
  const { study, deck, isStatic, learnerName, topicOf } = lesson;
  const { activitiesSolved, activitiesRevealed, answersShown, finnResults, learnerQuestions, meter } = now;
  const { player, cues, tracking, lessonStartedAt, preloadCue, playCue, stopCue } = play;
  // The end-of-lesson quiz: QUIZ_ASKED questions from the deck's pool, picked when the lesson ends
  const [quiz, setQuiz] = useState<{ state: 'waiting' | 'asking' | 'done' | 'skipped'; questions: QuizQuestion[]; right: number }>({ state: 'waiting', questions: [], right: 0 });

  // The end, first: the quiz (if the lesson has one, and it hasn't been done or skipped this time through)
  // (not in the study: its own quizzes come after the lesson, and this one would show answers to them)
  // (not in Blue Catfish: it stays as it was)
  const quizPool = !study && SHOW_END_QUIZ && !/^blue-catfish/.test(deck.lessonId) && deck.quiz && !deck.quiz.off && deck.quiz.questions.length >= QUIZ_ASKED ? deck.quiz.questions : null;
  useEffect(() => {
    if (player.status !== 'finished' || !quizPool) return;
    setQuiz((q) => (q.state === 'waiting' ? { state: 'asking', questions: pickQuiz(quizPool, QUIZ_ASKED), right: 0 } : q));
  }, [player.status, quizPool]);
  const quizShowing = player.status === 'finished' && !!quizPool && (quiz.state === 'waiting' || quiz.state === 'asking');
  const endQuiz = (how: 'done' | 'skipped', right = 0) => {
    cues.stop();
    tracking.track('tutor_decision', how === 'done' ? { action: 'quiz_done', right, of: quiz.questions.length } : { action: 'quiz_skip' });
    setQuiz((q) => ({ ...q, state: how, right }));
  };
  const { stateOf } = tracking;
  useEffect(() => {
    if (player.status !== 'finished' || quizShowing) return;   // (after the quiz)
    let cancelled = false;
    // The recap and the personal line are ONE clip (no gap around the name),
    // made while "Let's look back…" is playing
    if (!SPOKEN_FULL_RECAP) {
      const solved = [...activitiesSolved.current].filter((id) => !activitiesRevealed.current.has(id) && !answersShown.current.has(id)).length;
      const minutes = lessonStartedAt.current ? Math.max(1, Math.round((Date.now() - lessonStartedAt.current) / 60000)) : 0;
      // (static: the same ending for everyone, what was covered; nothing about what they did)
      const line = isStatic ? endingLine({ name: '', covered: shortRecap(deck), solved: 0, quiz: null, finn: [], questions: 0, minutes: 0 }) : endingLine({
        name: learnerName.trim(), covered: shortRecap(deck), solved,
        quiz: quiz.state === 'done' ? { right: quiz.right, of: quiz.questions.length } : null,
        finn: [...finnResults.current.values()].filter((r) => r.kind !== 'other').map((r) => r.kind === 'caught'),
        questions: learnerQuestions.current, minutes,
      });
      preloadCue(line);
      playCue({ text: line });
      return () => { cancelled = true; stopCue(); };
    }
    const hardest = HARDEST_FROM_METER ? meterHardest(deck, topicOf, meter.current) : hardestTopic(deck, topicOf, stateOf, finnResults.current);
    // (static: the lesson's recap alone, the same for everyone)
    const recap = [deck.recap?.trim(), isStatic ? '' : personalRecap(learnerName.trim(), hardest, finnResults.current)].filter(Boolean).join(' ');
    if (recap) preloadCue(recap);
    (async () => {
      if (!(await playCue('cue_conclusionIntro')) || cancelled) return;
      if (recap && (!(await playCue({ text: recap })) || cancelled)) return;
      await playCue('cue_conclusionOutro');
    })();
    return () => { cancelled = true; stopCue(); };
    // learnerName: as it was when the lesson ended
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player.status, quizShowing, deck, topicOf, stateOf, playCue, stopCue, preloadCue]);

  return { quiz, setQuiz, quizShowing, endQuiz, stateOf };
}
export type LessonEnd = ReturnType<typeof useLessonEnd>;
