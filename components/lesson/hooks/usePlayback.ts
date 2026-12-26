'use client';

import { useState, useRef, useEffect } from 'react';
import { useDeckPlayer } from '@/components/canvas/useDeckPlayer';
import { useTutor } from '@/components/canvas/useTutor';
import { useCues } from '@/components/canvas/useCues';
import { useLessonTracking } from '@/components/canvas/useLessonTracking';
import type { Variant } from '@/components/canvas/VariantOverlay';
import { activityReady } from '@/lib/canvas/queue';
import { currentAudio } from '@/lib/canvas/aiFields';
import { CONFUSED_PAUSE_MS } from '@/lib/settings';
import { FINN_HANDS_ON_DELAY_MS } from '@/lib/lesson/timings';
import { greeting, helloFromAi } from '@/lib/lesson/lines';
import type { Lesson } from '@/components/lesson/hooks/useLessonSetup';
import type { Memory } from '@/components/lesson/hooks/useLessonMemory';
import type { Screen } from '@/components/lesson/hooks/useLessonSettings';

/**
 * Playing the lesson: the deck player (slides and their recorded parts), the professor's and classmates' lines (cues),
 * the professor's answers (tutor), the record of what happened (tracking), and what is over the slide (variant).
 */
export function usePlayback({ lesson, now, screen }: { lesson: Lesson; now: Memory; screen: Screen }) {
  const { study, started, deck, topicOf, startAt, isStatic, learnerName, saysAi } = lesson;
  const { checked, topicEndRef, activitiesDone, midRef, setYourTurn, turnStarted, finnPlans, yourTurnRef, setFinnMoves, meter, guessRef } = now;
  const { classmateOnRef, matesHere } = screen;
  const [toast, setToast] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const lessonStartedAt = useRef(0);   // for the end screen's "you stuck with it for N minutes"
  // "Practise with new numbers" in a typed-answer box (components/canvas/Activity.tsx): the lesson waits while they do
  const holdRef = useRef<() => void>(() => {});
  const practiceHold = useRef(false);   // practising on this slide: it stays until Next is pressed
  useEffect(() => {
    const hold = () => holdRef.current();
    window.addEventListener('lesson-hold', hold);
    return () => window.removeEventListener('lesson-hold', hold);
  }, []);
  const [variant, setVariant] = useState<Variant | null>(null);
  const variantNow = useRef<Variant | null>(null);
  variantNow.current = variant;
  const [introDone, setIntroDone] = useState(false);
  // Between topics: "How did that section go?" (from = last slide of the topic, to = where next)
  const [selfCheck, setSelfCheck] = useState<{ from: number; to: number } | null>(null);
  const selfCheckRef = useRef(selfCheck);
  selfCheckRef.current = selfCheck;
  // The lesson's first clip waits while something else is talking: an answer (a question asked
  // during the hello) or a helper ("I'm lost" during the hello). Was: the lesson started the
  // moment the hello ended, over them. Once begun it stays begun (later on, those pause the
  // lesson themselves, and it carries on after them).
  // Static vs adaptive (study 1): the professor answers from the lesson's own words, read by the server (both groups were taught the same)
  const tutor = useTutor(!!study && (study.study ?? 1) === 1);
  const [begun, setBegun] = useState(false);
  const busyElsewhere = tutor.thinking || tutor.speaking || !!variant;
  useEffect(() => { if (started && introDone && !busyElsewhere) setBegun(true); }, [started, introDone, busyElsewhere]);
  const player = useDeckPlayer(deck, begun, {
    holdBefore: (from, to) => !checked.current.has(from) && (to >= deck.slides.length || topicOf[to] !== topicOf[from]),
    // End of a topic: maybe Finn asks something first, then "How did that section go?"
    onHold: (from, to) => { topicEndRef.current(from, to); },
    // A hands-on box: after the professor says what to do, the learner's turn (until done or skipped)
    waitAfter: (el) => (el.type === 'activity' && activityReady(el) && !activitiesDone.current.has(el.id)) || guessRef.current.due(el) || midRef.current.due(el),
    onWait: (el) => {
      if (el.type !== 'activity' && guessRef.current.due(el)) { guessRef.current.run(el); return; }
      if (el.type !== 'activity') { midRef.current.run(); return; }   // (a classmate's moment: the lesson carries on after it)
      setYourTurn(el.id);
      turnStarted.current.set(el.id, Date.now());
      // Finn has a go first (planned when the slide started), a moment after the learner's turn begins
      const plan = finnPlans.current.get(el.id);
      if (plan && classmateOnRef.current) {
        setTimeout(() => { if (yourTurnRef.current === el.id) setFinnMoves((m) => ({ ...m, [el.id]: { ...plan, nonce: Date.now() } })); }, FINN_HANDS_ON_DELAY_MS);
      }
      tracking.track('tutor_decision', { action: 'activity_start', kind: el.type === 'activity' ? el.kind : '' });
    },
    startAt,
    // The confusion meter, overall confused: plain words first (the boxes not heard yet, with their plain clip made), a little slower
    plainFirst: (el) => {
      if (isStatic) return false;
      // "Always simpler" (simpler words that stick): every part in its simpler words, when it has them
      if (alwaysSimplerRef.current && el.type !== 'activity' && !!el.plain?.trim()) return true;
      if (meter.current.overall().level !== 'confused' || el.type === 'activity' || plainHeard.current.has(el.id) || !currentAudio(el, 'plain')) return false;
      plainHeard.current.add(el.id);
      tracking.track('tutor_decision', { action: 'plain_first', box: el.id, overall: meter.current.overall().score });
      return true;
    },
    extraPause: () => (!isStatic && meter.current.overall().level === 'confused' ? CONFUSED_PAUSE_MS : 0),
  });
  // ("Practise with new numbers": the lesson doesn't move on from the box by itself; Next does. Was: paused, which
  // didn't stop the move to the next slide once the box was done)
  holdRef.current = () => { practiceHold.current = true; };
  useEffect(() => { practiceHold.current = false; }, [player.slideIndex]);
  // Simpler words that stick (SIMPLER_STICKS): asked for SIMPLER_STICKS_AFTER times, the rest of the lesson is simpler.
  // null: not yet (no switch shown); then the learner's switch under Simpler words
  const [alwaysSimpler, setAlwaysSimpler] = useState<boolean | null>(null);
  const alwaysSimplerRef = useRef(false);
  alwaysSimplerRef.current = alwaysSimpler === true;
  const simplerAsked = useRef(0);
  const plainHeard = useRef(new Set<string>());   // boxes said in plain words first (said again: the usual words)
  const cues = useCues(started);
  // The personal hello is made once they stop typing their name, so Start speaks at once
  const { preload: preloadLine } = cues;
  useEffect(() => {
    const name = learnerName.trim();
    if (started || name.length < 2) return;
    const t = setTimeout(() => preloadLine(saysAi ? helloFromAi(name, { mates: matesHere, ask: !isStatic }) : greeting(name)), 900);
    return () => clearTimeout(t);
  }, [learnerName, started, preloadLine, saysAi, matesHere, isStatic]);
  const cuesRef = useRef(cues);
  cuesRef.current = cues;
  // The study's skip lock: a part can be skipped once it has played (so nobody clicks through the lesson unheard:
  // one of the first participants finished it in 12 seconds). Not in a test run, a preview or outside the study.
  const skipLock = !!study && !study.test;
  const tracking = useLessonTracking(deck, started, player.slideIndex, player.status === 'finished');
  // Async steps (an answer or a cue finished) must act on the latest player, not the one from when they began
  const playerRef = useRef(player);
  playerRef.current = player;

  // The end, quick and about the learner: one line on what they covered, what they did (hands-on, the quiz, Finn's
  // mix-ups, questions, minutes), "Marine out!". One clip. (was: "Let's look back…", a 60-100 word recap of the facts,
  // the trickiest part and a reminder, and a goodbye: SPOKEN_FULL_RECAP)
  const { play: playCue, stop: stopCue, preload: preloadCue } = cues;   // stable, unlike `cues` (which changes as lines start and stop)

  return {
    toast, setToast, typed, setTyped, lessonStartedAt, practiceHold, variant, setVariant, variantNow, introDone, setIntroDone, selfCheck,
    setSelfCheck, selfCheckRef, tutor, player, alwaysSimpler, setAlwaysSimpler, alwaysSimplerRef, simplerAsked, plainHeard, cues, cuesRef, skipLock,
    tracking, playerRef, playCue, stopCue, preloadCue,
  };
}
export type Playback = ReturnType<typeof usePlayback>;
