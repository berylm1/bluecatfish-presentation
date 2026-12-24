'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import { useEmotionWatcher } from '@/components/hooks/useEmotionWatcher';
import { useHandRaise } from '@/components/hooks/useHandRaise';
import { useFacePresence } from '@/components/hooks/useFacePresence';
import type { CameraSees } from '@/components/canvas/CameraBubble';
import { SPEAKING } from '@/lib/lesson/playing';
import { HAND_RING_MS } from '@/lib/lesson/timings';
import type { Lesson } from '@/components/lesson/hooks/useLessonSetup';
import type { Memory } from '@/components/lesson/hooks/useLessonMemory';
import type { Screen } from '@/components/lesson/hooks/useLessonSettings';
import type { Playback } from '@/components/lesson/hooks/usePlayback';
import type { ChatLog } from '@/components/lesson/hooks/useChatLog';
import type { Floor } from '@/components/lesson/hooks/useFloor';
import type { Asking } from '@/components/lesson/hooks/useAsking';
import type { CheckIns } from '@/components/lesson/hooks/useCheckIns';

/**
 * The camera (when the learner turned it on; nothing leaves their device): a raised hand, looking away, a puzzled face.
 */
export function useCamera({ lesson, now, screen, play, chatLog, floor, mic, check }: { lesson: Lesson; now: Memory; screen: Screen; play: Playback; chatLog: ChatLog; floor: Floor; mic: Asking; check: CheckIns }) {
  const { started } = lesson;
  const { resumeAfterTurn } = now;
  const { cameraOn } = screen;
  const { variant, tracking, cues, tutor, playerRef, playCue } = play;
  const { tutorBusy } = chatLog;
  const { takeOverFromFinn } = floor;
  const { talk, micStatus } = mic;
  const { onEmotion, micBusy } = check;

  // Busy moments are skipped in onEmotion, so the camera isn't restarted for every answer
  const { ready: emotionReady, error: emotionError, live: liveFace, learning: faceLearning } = useEmotionWatcher(cameraOn && started, onEmotion);

  // Hand raise: stop at the end of the sentence, "Do you have a question?", listen
  const [handUpAt, setHandUpAt] = useState(0);   // for the camera bubble's yellow ring
  const onHandRaised = useCallback(() => {
    setHandUpAt(Date.now());
    if (!started || micBusy || variant) return;
    tracking.track('hand_raise');
    takeOverFromFinn();   // a raised hand during Finn's turn: the learner's question first
    resumeAfterTurn.current = true;
    const ask = () => cues.play('cue_handRaise').then((ok) => { if (ok) talk(); });
    if (tutorBusy) { tutor.finishSentence(); ask(); }
    else playerRef.current.interrupt(ask);
  }, [started, micStatus, variant, tracking, cues, talk, tutorBusy, tutor, takeOverFromFinn, playerRef, resumeAfterTurn]);
  const { progress: handProgress } = useHandRaise(cameraOn && started, onHandRaised);

  // Presence: looked away → pause and wait; back → pick up again
  const { present, error: presenceError } = useFacePresence(cameraOn && started);
  const awayPaused = useRef(false);
  const lastPresent = useRef<boolean | null>(null);
  useEffect(() => {
    if (!cameraOn || !started) { lastPresent.current = null; return; }
    if (lastPresent.current === null) { lastPresent.current = present; return; }   // first reading
    if (present === lastPresent.current) return;
    lastPresent.current = present;
    const p = playerRef.current;
    if (!present) {
      tracking.track('presence_away');
      if (SPEAKING.includes(p.status) && !tutorBusy) {
        p.pause();
        awayPaused.current = true;
        playCue('cue_away');
      }
    } else {
      tracking.track('presence_back');
      if (awayPaused.current) {
        awayPaused.current = false;
        playCue('cue_back').then((ok) => { if (ok) playerRef.current.resume(); });
      }
    }
  }, [present, cameraOn, started, tracking, playCue, tutorBusy, playerRef]);

  // The camera bubble: yellow for a raised hand (for a few seconds), then what the face shows
  const [, tick] = useState(0);
  const handShowing = Date.now() - handUpAt < HAND_RING_MS;
  useEffect(() => {
    if (!handUpAt) return;
    const t = setTimeout(() => tick((n) => n + 1), HAND_RING_MS);   // turn the yellow off again
    return () => clearTimeout(t);
  }, [handUpAt]);
  const cameraSees: CameraSees =
    emotionError || presenceError ? 'error'
      : !emotionReady ? 'starting'
        : handShowing ? 'hand'
          : !present ? 'away'
            : faceLearning ? 'learning'   // the first ~10 s: learning their normal face
            : liveFace === 'confused' ? 'confused'
              : liveFace === 'bored' ? 'bored'
                : 'here';

  return { emotionReady, emotionError, handProgress, present, presenceError, cameraSees };
}
export type CameraPart = ReturnType<typeof useCamera>;
