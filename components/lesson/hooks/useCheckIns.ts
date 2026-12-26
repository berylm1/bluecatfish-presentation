'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import type { LearnerEmotion } from '@/components/hooks/useEmotionWatcher';
import { METER_CHECK_IN, CHECK_IN_EVERY_MS, ADAPTIVE_SECTION_CHECK } from '@/lib/settings';
import { t } from '@/lib/uiText';
import type { ConfusionSignal } from '@/lib/confusion';
import { SPEAKING } from '@/lib/lesson/playing';
import { CHECK_IN_LINE, SMOOTH_LINE, REPLAY_ASK_SKIPPED } from '@/lib/lesson/lines';
import type { Lesson } from '@/components/lesson/hooks/useLessonSetup';
import type { Memory } from '@/components/lesson/hooks/useLessonMemory';
import type { Screen } from '@/components/lesson/hooks/useLessonSettings';
import type { Playback } from '@/components/lesson/hooks/usePlayback';
import type { Confusion } from '@/components/lesson/hooks/useConfusion';
import type { ChatLog } from '@/components/lesson/hooks/useChatLog';
import type { Speaking } from '@/components/lesson/hooks/useSpeaking';
import type { Classmates } from '@/components/lesson/hooks/useClassmates';
import type { Asking } from '@/components/lesson/hooks/useAsking';

/**
 * The professor notices ("that part seems a little tricky…"): from the camera, or from the confusion meter.
 */
export function useCheckIns({ lesson, now, screen, play, conf, chatLog, speech, mates, mic }: { lesson: Lesson; now: Memory; screen: Screen; play: Playback; conf: Confusion; chatLog: ChatLog; speech: Speaking; mates: Classmates; mic: Asking }) {
  const { started, isStatic, topicOf, study } = lesson;
  const { yourTurnRef, setActivityHint, resumeAfterTurn, skipTranscript, meter, finnBusy, detourBusy } = now;
  const { tracking, playerRef, variant, cues, selfCheckRef, player, preloadCue } = play;
  const { feel, noteStruggle, onMeter, meterNow } = conf;
  const { tutorBusy, addLine } = chatLog;
  const { act } = speech;
  const { calmRef } = screen;
  const { helped } = mates;
  const { micStatus, checkIn, checkInFor, setAskingHelp, talk, checkInAnswered, checkInYes } = mic;
  const [mood, setMood] = useState<LearnerEmotion | null>(null);

  /* ------------------------------------------------ camera: the instructor notices */

  // The mic is mid-turn (it can be 'off' when interruptions are off: that's free)
  const micBusy = micStatus === 'listening' || micStatus === 'processing';

  // Emotion check-in: sustained confusion or boredom on camera → the professor
  // finishes the sentence, asks, and listens; "yes" helps, silence carries on.
  const onEmotion = useCallback((state: LearnerEmotion) => {
    // (into the meter whatever's going on: a camera guess, low weight; a bored face counts apart)
    if (state === 'confused' || state === 'bored') feel(state === 'confused' ? 'puzzled' : 'bored');
    // Puzzled while doing a hands-on box: no interruption, just the hand showing how again
    if (state === 'confused' && yourTurnRef.current) {
      tracking.track('emotion_state', { state, during: 'activity' }, { confusion_marks: 1 });
      tracking.track('tutor_decision', { action: 'activity_hint', why: 'face' });
      setActivityHint((n) => n + 1);
      return;
    }
    if (calmRef.current) return;   // (calm mode: noticed, but nobody stops the lesson for it)
    const p = playerRef.current;
    if (!started || tutorBusy || variant || checkIn.current || micBusy || !SPEAKING.includes(p.status)) return;
    setMood(state);
    tracking.track('emotion_state', { state }, state === 'confused' ? { confusion_marks: 1 } : undefined);
    if (state === 'confused') noteStruggle();
    lastCheckIn.current = Date.now();   // (the meter's check-in waits a while after this one)
    p.interrupt(() => {
      cues.play(state === 'confused' ? 'cue_confused' : 'cue_bored').then((ok) => {
        if (!ok) return;
        checkInFor.current = null;   // (the camera's: "yes" counts where they are)
        checkIn.current = state;
        setAskingHelp(state);
        resumeAfterTurn.current = true;
        talk();
      });
    });
  }, [started, tutorBusy, variant, micStatus, tracking, cues, talk, noteStruggle, feel, checkIn, checkInFor, playerRef, resumeAfterTurn, setActivityHint, setAskingHelp, yourTurnRef, calmRef]);
  /** The Yes / No buttons under a check-in (for learners without a working mic, or who'd rather click). */
  const answerCheckInButton = (yes: boolean) => {
    const asked = checkIn.current;
    if (!asked) return;
    checkIn.current = null;
    checkInAnswered(asked, yes ? 'yes' : 'no', 'button');
    addLine('you', yes ? t('Yes') : t('No thanks'));
    resumeAfterTurn.current = false;   // the button decides what happens next, not the end of the mic turn
    // The mic is listening for the spoken answer: stop it, and ignore what it heard
    if (micStatus === 'listening' || micStatus === 'processing') {
      skipTranscript.current = true;
      if (micStatus === 'listening') talk();
    }
    if (!yes) playerRef.current.resume();
    else if (asked === 'confused') checkInYes();
    else act('cmd_nextSlide', () => playerRef.current.nextSlide());
  };

  // The meter: a box got confusing ("now", sure, without "I'm lost", which brings its own help, and not just the camera,
  // which has its own check-in above): once the professor has moved on to the next box, the same check-in
  // ("…want me to go over it a different way?"), at most once a box and once a minute
  const checkInDue = useRef<{ key: string; slide: number; box: string | null; at: number } | null>(null);
  const checkInDone = helped;   // (one set: a box gets one offer of help, the professor's or a classmate's)
  const lastCheckIn = useRef(0);
  // (not for hands-on boxes: their mistakes have their own help, the hand showing how and the professor stepping in)
  const HANDS_ON_SIGNALS: ConfusionSignal[] = ['wrong_move', 'wrong_again', 'stepped_in', 'hint', 'solved'];
  onMeter.current = (signal, where) => {
    if (isStatic) return;   // (static: the meter only records)
    if (signal === 'lost' || signal === 'puzzled' || HANDS_ON_SIGNALS.includes(signal) || !METER_CHECK_IN) return;
    const pt = meter.current.point(where);
    const key = `${where.slide}:${where.box ?? ''}`;
    if (!pt || pt.level !== 'confused' || !pt.sure || pt.signals.lost || checkInDone.current.has(key)) return;
    if (HANDS_ON_SIGNALS.some((k) => pt.signals[k])) return;
    checkInDue.current = { key, slide: where.slide, box: where.box ?? null, at: Date.now() };
  };
  useEffect(() => {
    const due = checkInDue.current;
    if (!due || !started) return;
    if (calmRef.current) { checkInDue.current = null; return; }
    const p = playerRef.current;
    // (gone by, or a classmate's question helped with it meanwhile: never mind)
    if (Date.now() - due.at > CHECK_IN_EVERY_MS || p.slideIndex !== due.slide || checkInDone.current.has(due.key)) { checkInDue.current = null; return; }
    // after the sentence: on the next box (not over the help they just asked for), when nothing else is going on
    if (p.status !== 'playing' || !p.activeId || p.activeId === due.box || Date.now() - lastCheckIn.current < CHECK_IN_EVERY_MS) return;
    if (tutorBusy || variant || checkIn.current || micBusy || yourTurnRef.current || selfCheckRef.current || finnBusy.current || detourBusy.current) return;
    checkInDue.current = null;
    checkInDone.current.add(due.key);
    lastCheckIn.current = Date.now();
    tracking.track('tutor_decision', { action: 'checkin_offer', why: 'meter', box: due.box, byMeter: true, ...meterNow(topicOf[due.slide] ?? 0) });
    p.interrupt(() => {
      cues.play({ text: CHECK_IN_LINE }).then((ok) => {
        if (!ok) return;
        checkInFor.current = { slide: due.slide, box: due.box };
        checkIn.current = 'confused';
        setAskingHelp('confused');
        resumeAfterTurn.current = true;
        talk();
      });
    });
  }, [started, player.activeId, player.status, tutorBusy, variant, micBusy, tracking, cues, talk, topicOf, meterNow, checkIn, checkInFor, detourBusy, finnBusy, playerRef, resumeAfterTurn, selfCheckRef, setAskingHelp, yourTurnRef, calmRef]);
  useEffect(() => { if (!started) return; preloadCue(CHECK_IN_LINE); if (ADAPTIVE_SECTION_CHECK && !study) { preloadCue(SMOOTH_LINE); preloadCue(REPLAY_ASK_SKIPPED); } }, [started, preloadCue, study]);

  return { mood, micBusy, onEmotion, answerCheckInButton, checkInDue, checkInDone };
}
export type CheckIns = ReturnType<typeof useCheckIns>;
