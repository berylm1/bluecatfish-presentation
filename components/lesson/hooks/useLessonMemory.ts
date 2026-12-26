'use client';

import { useCallback, useRef, useState } from 'react';
import type { SlideElement } from '@/lib/canvas/types';
import type { ClassmateId } from '@/lib/classmates';
import type { FinnMove } from '@/components/canvas/Activity';
import { ConfusionMeter } from '@/lib/confusion';
import type { FinnResult } from '@/lib/lesson/types';
import { patiently } from '@/lib/lesson/patience';

/**
 * What the parts of the lesson need to know about each other while it runs: whose turn it is, what has been asked and
 * by whom, which hands-on boxes are done. A part owns what only it uses; what several use (or an earlier one needs from a
 * later one) is kept here. Nothing here decides anything.
 */
export function useLessonMemory() {
  const learnerAskedAt = useRef(0);   // when the learner last asked something (MID_AFTER_ASK_MS)
  const [classmateSaying, setClassmateSaying] = useState<ClassmateId | null>(null);   // who's talking now
  // A topic ended (useTopicEnd sets it)
  const topicEndRef = useRef<(from: number, to: number) => void>(() => {});
  // A classmate's moment after a box's sentence (useClassmates sets it)
  const midRef = useRef<{ due: (el: SlideElement) => boolean; run: () => void }>({ due: () => false, run: () => {} });
  // Guess first: the question before a topic, and coming back to it (useGuessFirst sets it)
  const guessRef = useRef<{ due: (el: SlideElement) => boolean; run: (el: SlideElement) => void }>({ due: () => false, run: () => {} });
  const answeredAt = useRef(0);   // when the learner last answered a question of the lesson's (useFloor)
  // Hands-on boxes: the ones finished this lesson, and the one it's waiting on now
  const activitiesDone = useRef(new Set<string>());
  const activitiesSolved = useRef(new Set<string>());   // done by the learner (not skipped): drawn finished if drawn again
  const activitiesRevealed = useRef(new Set<string>());   // skipped: shown with the answers filled in
  const answersShown = useRef(new Set<string>());   // finished with an answer given away ("Show me"): done, not solved
  const turnStarted = useRef(new Map<string, number>());   // when the learner's turn began (time to finish, for the stats)
  const [yourTurn, setYourTurn] = useState<string | null>(null);
  const yourTurnRef = useRef(yourTurn);
  yourTurnRef.current = yourTurn;
  const [activityHint, setActivityHint] = useState(0);   // bumped: the hands-on box shows its example hand again
  // Finn's turn in hands-on boxes (by element id), and the item the professor explained after repeated mistakes
  const [finnMoves, setFinnMoves] = useState<Record<string, FinnMove>>({});
  const checked = useRef(new Set<number>());   // topic-end slides already asked about
  /*
   * The confusion meter (lib/confusion.ts): every learner action adds points at the box where it happened.
   * The reactions read its levels (point, topic, overall); its level changes and each topic's snapshot are
   * logged for the study (confusion_level, confusion_topic). Never shown to the learner.
   */
  const meter = useRef(new ConfusionMeter());
  const detourBusy = useRef(false);   // answers to questions in class are being given (runTogether / runDetour)

  /* --------------------------------------------- the question bank (lib/canvas/bank.ts) */
  const askTurn = useRef(0);   // bumped by every learner turn: an older question's follow-ups stop
  const learnerQuestions = useRef(0);   // asked this lesson (the end screen)

  /* --------------------------------------------- Finn, the AI classmate */
  // Topics the learner has been in (for how often they ask), and topic ends since a classmate last spoke
  const topicsSeen = useRef(new Set<number>());
  const classmateWho = useRef<ClassmateId[]>([]);         // who spoke at each classmate turn so far
  const lastMixUp = useRef(-2);                            // the turn of Finn's last mix-up (none yet: the 2nd turn can be one)
  const midTopics = useRef(new Set<number>());   // topics a classmate already spoke in, mid-topic
  const mateTalkAt = useRef(0);                    // when the learner last asked or a classmate last spoke (a mid-topic moment waits after)
  const shaky = useRef(new Set<number>());         // topics the learner rated "Kind of" or "Lost me"
  const carried = useRef(new Set<number>());       // ...whose leftover question a classmate already asked (lostQuestion)
  const midResume = useRef(false);                 // a mid-topic answer is up: "Back to the lesson" goes on to the next box
  const classmateTopics = useRef(new Set<number>());   // topics a classmate already spoke at the end of
  const finnResults = useRef(new Map<number, FinnResult>());   // topic → how the learner did on Finn's mistake there

  // Finn's turn at a topic's end (his line, the professor's answer); bumped when the learner takes over
  const finnTurn = useRef(0);
  const finnBusy = useRef(false);
  // Finn said something wrong on purpose: waiting for the learner to say if he's right
  // null = called off (the learner moved on, or gave a command instead)
  const finnCheck = useRef<((verdict: string | null) => void) | null>(null);
  const micRef = useRef<{ status: string; talk: () => void }>({ status: 'off', talk: () => {} });   // the mic (useAsking sets it)
  // Waiting for the learner's call on Finn: 'buttons' (Not quite! / He's right / Not sure), then 'open' (the professor
  // asked them to say more: no one-click answers, just their words, typed or said)
  const [finnWaiting, setFinnWaiting] = useState<false | 'buttons' | 'open' | 'explain' | 'guide' | 'guess'>(false);
  const [finnReply, setFinnReply] = useState('');
  const finnHow = useRef<'voice' | 'button' | 'typed'>('button');   // how the last answer came (a button has no reasons in it)
  // Topics where "another way to see it" was used (useSectionCheck): hard ones
  const helperUsed = useRef(new Set<number>());

  // Paused on purpose before talking? Then a turn with nothing in it leaves it paused
  const resumeAfterTurn = useRef(true);
  const mapUp = useRef(false);        // the lesson's map is open (useLessonMap): nothing goes on without them meanwhile
  const patient = useCallback((done: () => void, ms: number) => patiently(() => mapUp.current, ms, done), []);   // a wait for the learner
  const helpComing = useRef(false);   // "Show another way" is being fetched (useAnswers)
  const skipTranscript = useRef(false);   // answered with a button: drop what the mic heard

  // "Give me a hint", said or typed (useHandsOn sets it): false when there's nothing to hint at
  const hintWanted = useRef<() => boolean>(() => false);
  const mapWanted = useRef<(goOn?: boolean) => boolean>(() => false);   // "where am I?": opens the map (useLessonMap); false: this lesson has none

  // Finn's plan for each hands-on box on a slide, made when the slide starts (so his line is ready to say)
  const finnPlans = useRef(new Map<string, Omit<FinnMove, 'nonce'>>());

  return {
    learnerAskedAt, classmateSaying, setClassmateSaying, topicEndRef, midRef, activitiesDone, activitiesSolved, activitiesRevealed, answersShown,
    turnStarted, yourTurn, setYourTurn, yourTurnRef, activityHint, setActivityHint, finnMoves, setFinnMoves, checked, meter, detourBusy, askTurn,
    learnerQuestions, topicsSeen, classmateWho, lastMixUp, midTopics, mateTalkAt, shaky, carried, midResume, classmateTopics, finnResults, finnTurn,
    finnBusy, finnCheck, micRef, finnWaiting, setFinnWaiting, finnReply, setFinnReply, finnHow, helperUsed, resumeAfterTurn, skipTranscript,
    finnPlans, hintWanted, mapWanted, mapUp, patient, helpComing, guessRef, answeredAt,
  };
}
export type Memory = ReturnType<typeof useLessonMemory>;
