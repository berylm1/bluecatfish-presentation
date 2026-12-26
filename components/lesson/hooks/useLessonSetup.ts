'use client';

import { useMemo, useState, useEffect, useCallback } from 'react';
import { topicIndexes, shownWords } from '@/lib/canvas/queue';
import type { Deck } from '@/lib/canvas/types';
import { LASER_TRACING, LESSON_MAP } from '@/lib/settings';
import { guessesFirst } from '@/lib/canvas/guess';
import { setLearnerLesson } from '@/lib/learnerSession';
import { setTeacherName, setTeacherPicture } from '@/lib/teacher';
import { enterProfile } from '@/lib/canvas/lessonContext';
import { CLASSMATES_ON_SCREEN, HINT_LADDER, QUIZ_RECALL, SAYS_ITS_AI } from '@/lib/settings';
import { featureOn, profileOf, teacherPicture, usesMath } from '@/lib/canvas/profile';
import { setMathText } from '@/lib/mathText';
import { setUiText, isEnglish } from '@/lib/uiText';
import type { StudyRecord } from '@/lib/study/client';
import { setTeacher } from '@/lib/lesson/teacher';

/**
 * The lesson itself and who is taking it: the deck, its profile (teacher, language, subject), the version they get
 * (static, study group, with or without the classmates), their name, and whether they have started.
 */
export function useLessonSetup({ deck, preview, startAt = 0, study = null, staticMode = false, cameraStart = false }: { deck: Deck; preview: boolean; startAt?: number; study?: StudyRecord | null; staticMode?: boolean; cameraStart?: boolean }) {
  // The study's group without the classmates: no Maya, Finn or Leo anywhere (and no switch to bring them in).
  // Static vs adaptive's adaptive group has them; its static group has nothing that responds (isStatic)
  // (outside the study: the home page's "Static" choice, ?mode=static, is the static group's lesson, nothing saved to the study)
  const matesAllowed = !study ? !staticMode : study.group === 'classmates' || study.group === 'adaptive';
  /*
   * Static vs adaptive, the static group: the professor reads the slides and nothing responds. Pause, Repeat and moving between slides
   * stay (like a video); asking (Talk, typing, said commands), "I'm lost", "simpler please", the camera, the
   * classmates, the meter's reactions, helper slides and plain words are off. A hands-on box keeps its own right and
   * wrong, with no hints, no professor stepping in and no praise. "How did that section go?" is asked, and nothing
   * follows. The meter still runs, unseen, for the results.
   */
  const isStatic = study ? study.group === 'static' : staticMode;
  // The lesson's profile (what it's about, its teacher, its family card): the server's AI goes by it too (X-Lesson)
  const profile = useMemo(() => profileOf(deck), [deck]);
  setTeacher(profile.teacher);
  setTeacherName(profile.teacher.name);
  // (the words on the buttons, in the lesson's language: lib/uiText.ts. An English lesson: as written)
  setUiText(!isEnglish(profile.language) && deck.ui?.language === profile.language ? deck.ui.text : null);
  setTeacherPicture(teacherPicture(profile));
  enterProfile(profile);   // (which recorded clips are this lesson's voice: lib/canvas/aiFields.ts audioKey)
  setMathText(usesMath(profile));   // (a math lesson: fractions shown stacked, lib/mathText.tsx)
  setLearnerLesson(deck.lessonId);
  // The classmates go by what's on the screen (the lesson on its own: the study is as it was, CLASSMATES_ON_SCREEN)
  const onScreen = CLASSMATES_ON_SCREEN && !study;
  // From the research papers (lib/settings.ts): the teacher says what they are, better conversation, the quiz's question
  // before its choices. Never in the study; off for Blue Catfish unless switched on there
  const saysAi = SAYS_ITS_AI && !study && featureOn(profile, 'saysAi', deck.lessonId);
  const betterTalk = !study && !isStatic && featureOn(profile, 'betterTalk', deck.lessonId);
  const quizRecall = QUIZ_RECALL && !study && featureOn(profile, 'quizRecall', deck.lessonId);
  const hintLadder = HINT_LADDER && !study && !isStatic && featureOn(profile, 'hintLadder', deck.lessonId);
  const laserTracing = LASER_TRACING && !study && !isStatic && featureOn(profile, 'laserTracing', deck.lessonId);
  const mapOffered = LESSON_MAP && !study && !isStatic && featureOn(profile, 'lessonMap', deck.lessonId);
  const guessFirst = !study && !isStatic && guessesFirst(deck);
  const [started, setStarted] = useState(false);
  // What to call the learner (optional, asked on the start screen; remembered on this browser)
  const [learnerName, setLearnerName] = useState('');
  // (the study: the name they gave on its name page, app/study; kept in this browser only, never sent to the study)
  // (the same letters-only filter as typing it: what's kept on the browser goes into the AI's instructions)
  useEffect(() => { try { setLearnerName((localStorage.getItem('learnerName') ?? '').replace(/[^\p{L}\p{N} '.-]/gu, '').slice(0, 24)); } catch { /* private mode */ } }, []);
  const topicOf = useMemo(() => topicIndexes(deck.slides), [deck]);

  /** What the learner is looking at, for the tutor: the slide's text and what's being said. */
  const slideText = useCallback((i: number) => {
    const s = deck.slides[i];
    return s ? s.elements.map((e) => (e.type === 'text' ? e.text : shownWords(e) ? `[${e.type}: ${shownWords(e)}]` : '')).filter(Boolean).join(' | ') : '';
  }, [deck]);

  return {
    deck, preview, startAt, study, staticMode, cameraStart, matesAllowed, isStatic, profile, onScreen, started, setStarted, learnerName,
    setLearnerName, topicOf, slideText, saysAi, betterTalk, quizRecall, hintLadder, guessFirst, laserTracing, mapOffered,
  };
}
export type Lesson = ReturnType<typeof useLessonSetup>;
