'use client';

import { BLUE_CATFISH } from '@/lib/canvas/profile';
import { isEnglish, t } from '@/lib/uiText';
import type { Progress } from '@/lib/lesson/progress';
import { welcomeBack, greeting, helloFromAi } from '@/lib/lesson/lines';
import { TEACHER } from '@/lib/lesson/teacher';
import type { Lesson } from '@/components/lesson/hooks/useLessonSetup';
import type { Memory } from '@/components/lesson/hooks/useLessonMemory';
import type { Playback } from '@/components/lesson/hooks/usePlayback';
import type { Confusion } from '@/components/lesson/hooks/useConfusion';
import type { ProgressPart } from '@/components/lesson/hooks/useProgress';
import type { ChatLog } from '@/components/lesson/hooks/useChatLog';
import type { Floor } from '@/components/lesson/hooks/useFloor';
import type { Answers } from '@/components/lesson/hooks/useAnswers';
import type { QuestionBank } from '@/components/lesson/hooks/useQuestionBank';
import type { Classmates } from '@/components/lesson/hooks/useClassmates';
import type { Screen } from '@/components/lesson/hooks/useLessonSettings';
import type { SectionCheck } from '@/components/lesson/hooks/useSectionCheck';
import type { TopicEnd } from '@/components/lesson/hooks/useTopicEnd';
import type { Asking } from '@/components/lesson/hooks/useAsking';
import type { LessonEnd } from '@/components/lesson/hooks/useLessonEnd';
import type { CheckIns } from '@/components/lesson/hooks/useCheckIns';
import type { HandsOn } from '@/components/lesson/hooks/useHandsOn';
import type { GuessFirst } from '@/components/lesson/hooks/useGuessFirst';

/**
 * Starting the lesson (from the beginning, or where they left off) and starting over.
 */
export function useStartLesson({ lesson, now, screen, play, conf, progress, chatLog, floor, answers, bank, mates, section, topicEnd, mic, end, check, hands, guess }: { lesson: Lesson; now: Memory; screen: Screen; play: Playback; conf: Confusion; progress: ProgressPart; chatLog: ChatLog; floor: Floor; answers: Answers; bank: QuestionBank; mates: Classmates; section: SectionCheck; topicEnd: TopicEnd; mic: Asking; end: LessonEnd; check: CheckIns; hands: HandsOn; guess: GuessFirst }) {
  const { preview, deck, topicOf, setStarted, learnerName, study, profile, saysAi, isStatic } = lesson;
  const { matesHere } = screen;
  const {
    finnTurn, finnBusy, setClassmateSaying, checked, activitiesDone, activitiesSolved, activitiesRevealed, answersShown, classmateTopics,
    finnResults, classmateWho, lastMixUp, midTopics, shaky, carried, helperUsed, midResume, mateTalkAt, meter, setYourTurn, learnerQuestions,
    topicsSeen,
  } = now;
  const { variant, setVariant, plainHeard, setSelfCheck, cues, player, lessonStartedAt, setIntroDone } = play;
  const { struggles, struggleSlide, liveLevel, topicLeft, lastPartial } = conf;
  const { forgetProgress } = progress;
  const { setChat } = chatLog;
  const { finnVerdict, takeOverFromFinn } = floor;
  const { variantAfter, variantMode, helperSeq, setHelperActive } = answers;
  const { bankAsked } = bank;
  const { classmateAsked, finnReady, ownUp, curious, midMatch, midPending, endsSinceTurn, endsCounted } = mates;
  const { cancelAnswer, setReplayOffer } = section;
  const { roomCount, setRoom } = topicEnd;
  const { checkInFor } = mic;
  const { setQuiz } = end;
  const { checkInDue, checkInDone } = check;
  const { finnSpoken, mistakeCounts, steppedIn } = hands;

  /** A fresh lesson from the first slide: Finn asks again, hands-on boxes wait again (the end screen, and ↺ at the top left). */
  function startOver() {
    // whatever is going on now stops: an answer, Finn's turn, a helper
    // (always, not only when they look busy: an answer still loading its first sentence, or Finn's
    // turn between his line and the answer, didn't, and went on over the restarted lesson)
    finnVerdict(null, 'button');
    takeOverFromFinn();
    finnTurn.current++;   // a Finn turn in progress sees it's over at its next step
    finnBusy.current = false;
    cancelAnswer();
    setClassmateSaying(null);
    if (variant) { variantAfter.current = null; variantMode.current = 'answer'; setVariant(null); helperSeq.current++; setHelperActive(null); }
    checked.current.clear(); activitiesDone.current.clear(); activitiesSolved.current.clear(); activitiesRevealed.current.clear(); answersShown.current.clear(); classmateTopics.current.clear(); classmateAsked.current = []; finnReady.current.clear(); finnResults.current.clear(); ownUp.current = null;
    roomCount.current = 0; setRoom(null);
    classmateWho.current = []; lastMixUp.current = -2; curious.current.clear(); struggles.current.clear();
    midTopics.current.clear(); shaky.current.clear(); carried.current.clear(); helperUsed.current.clear(); midMatch.current.clear(); midPending.current = null; midResume.current = false; struggleSlide.current = -1; mateTalkAt.current = 0;
    finnSpoken.current.clear(); mistakeCounts.current.clear(); steppedIn.current.clear(); hands.ladder.forget(); guess.forgetGuesses();
    meter.current.reset(); liveLevel.current = 'clear'; topicLeft.current = null; lastPartial.current = '';
    plainHeard.current.clear(); checkInDue.current = null; checkInDone.current.clear(); checkInFor.current = null;
    // (a preview never touches the learner's saved place in this browser)
    setSelfCheck(null); setYourTurn(null); cues.stop(); if (!preview) forgetProgress(); player.restart();
    lessonStartedAt.current = Date.now();
    setQuiz({ state: 'waiting', questions: [], right: 0 });
    setReplayOffer(null);
    setChat([]);   // a fresh lesson: a fresh chat
    bankAsked.current.clear();
    learnerQuestions.current = 0;
    topicsSeen.current.clear(); endsSinceTurn.current = 0; endsCounted.current.clear();
  }

  function startLesson(from?: Progress & { index: number }) {
    if (from) {
      // back where they were, with Finn's turns as they were
      finnResults.current = new Map(from.finn);
      classmateTopics.current = new Set(from.asked);
      if (from.mates) {
        classmateWho.current = from.mates.who; lastMixUp.current = from.mates.mixUp; struggles.current = new Map(from.mates.struggles);
        midTopics.current = new Set(from.mates.mid); shaky.current = new Set(from.mates.shaky); carried.current = new Set(from.mates.carried); helperUsed.current = new Set(from.mates.used ?? []);
      }
      if (from.meter) meter.current.restore(from.meter, Date.now(), (topic, slide) => slide < deck.slides.length && topicOf[slide] === topic);
      player.goToSlide(from.index);
    }
    setStarted(true);
    lessonStartedAt.current = Date.now();
    const name = learnerName.trim();
    if (!study) try { localStorage.setItem('learnerName', name); } catch { /* private mode */ }
    // A name: a personal hello (spoken live); otherwise the recorded intro. Coming back: "Welcome back"
    (from ? cues.play({ text: welcomeBack(name) }) : saysAi ? cues.play({ text: helloFromAi(name, { mates: matesHere, ask: !isStatic }) }) : name ? cues.play({ text: greeting(name) }) : TEACHER.name === BLUE_CATFISH.teacher.name && isEnglish(profile.language) ? cues.play('cue_intro') : cues.play({ text: t("Hey! I'm {teacher}. Let's dive in.", { teacher: TEACHER.name }) })).finally(() => setIntroDone(true));
  }

  return { startOver, startLesson };
}
export type StartLesson = ReturnType<typeof useStartLesson>;
