'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import { SHORT_ANSWERS, MORE_WAIT_WITH_MORE_MS, MORE_WAIT_MS } from '@/lib/settings';
import type { MoreItem } from '@/lib/lesson/types';
import type { Lesson } from '@/components/lesson/hooks/useLessonSetup';
import type { Memory } from '@/components/lesson/hooks/useLessonMemory';
import type { Screen } from '@/components/lesson/hooks/useLessonSettings';
import type { Playback } from '@/components/lesson/hooks/usePlayback';

/**
 * "Anything else, or shall we go on?" after the learner's own question, and what "Tell me more" can expand.
 */
export function useAnythingElse({ lesson, now, screen, play }: { lesson: Lesson; now: Memory; screen: Screen; play: Playback }) {
  const { isStatic } = lesson;
  const { micRef, skipTranscript, yourTurnRef, askTurn, resumeAfterTurn, mapUp } = now;
  const { interruptOn } = screen;
  const { tracking, cuesRef, player } = play;

  // After the learner's own question is answered: "Anything else, or shall we go on?" Go on (the button, saying
  // so, or no answer for a few seconds) carries on with `next`; another question is answered as usual, and the
  // offer comes again after it. (asked for by the first participants: the lesson just carried on)
  const [moreOffer, setMoreOffer] = useState<false | 'asked' | 'waiting'>(false);
  const moreNext = useRef<(() => void) | null>(null);
  const moreMode = useRef<'asked' | 'waiting'>('asked');
  const moreTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // "Tell me more": what the last answer was about (one per question on a "Your questions" slide), shown as chips
  const moreAbout = useRef<MoreItem[]>([]);
  const answeredAt = useRef(0);   // when the last answer to the learner ended (FOLLOW_UP_COOLDOWN_MS)
  const [moreChips, setMoreChips] = useState<{ key: string; label: string; area?: number }[]>([]);
  const setMore = useCallback((items: MoreItem[]) => {
    moreAbout.current = SHORT_ANSWERS ? items : [];
    setMoreChips(SHORT_ANSWERS ? items.map(({ key, label, area }) => ({ key, label, area })) : []);
  }, []);
  const endMore = useCallback(function end(go: boolean, how: 'voice' | 'button' | 'typed' | 'timer') {
    const next = moreNext.current;
    if (!next) return;
    // (they're looking at the map: the offer waits for them)
    if (how === 'timer' && mapUp.current) { moreTimer.current = setTimeout(() => end(true, 'timer'), MORE_WAIT_MS); return; }
    moreNext.current = null;
    setMore([]);
    if (moreTimer.current) clearTimeout(moreTimer.current);
    moreTimer.current = null;
    setMoreOffer(false);
    // answered with a button while the mic listens: stop it, and ignore what it heard
    const mic = micRef.current;
    if (how === 'button' && (mic.status === 'listening' || mic.status === 'processing')) {
      skipTranscript.current = true;
      if (mic.status === 'listening') mic.talk();
    }
    tracking.track('tutor_decision', { action: 'more_offer', answer: go ? 'go_on' : 'another', how });
    if (go) next();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tracking]);
  const offerMore = useCallback(async (next: () => void, again = false) => {
    if (isStatic || yourTurnRef.current) { setMore([]); next(); return; }   // (in a hands-on box: straight back to it)
    const my = askTurn.current;
    answeredAt.current = Date.now();   // (an answer just ended: the follow-up cooldown starts)
    // (again: after "Tell me more", the offer comes back without "Anything else?" said a second time)
    const ok = again ? true : await cuesRef.current.play('cue_more');
    if (my !== askTurn.current) return;   // a newer question or a command took over: it decides
    if (!ok) { next(); return; }
    moreNext.current = next;
    moreMode.current = 'asked';
    setMoreOffer('asked');
    // the mic listens for the answer (nothing said: it gives up by itself, and the lesson goes on); else a timer
    if (interruptOn && micRef.current.status === 'idle') { resumeAfterTurn.current = false; micRef.current.talk(); }
    else moreTimer.current = setTimeout(() => endMore(true, 'timer'), moreAbout.current.length ? MORE_WAIT_WITH_MORE_MS : MORE_WAIT_MS);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endMore, interruptOn, isStatic, setMore]);
  // The lesson is playing again some other way (▶, Back, Next part): the offer is over
  useEffect(() => {
    if (!moreOffer || player.status !== 'playing') return;
    moreNext.current = null;
    if (moreTimer.current) clearTimeout(moreTimer.current);
    moreTimer.current = null;
    setMoreOffer(false);
  }, [moreOffer, player.status]);
  /** "Ask another": the lesson waits for their question (typed or said), or Go on */
  const askAnother = () => {
    if (!moreNext.current) return;
    if (moreTimer.current) clearTimeout(moreTimer.current);
    moreTimer.current = null;
    moreMode.current = 'waiting';
    setMoreOffer('waiting');
    tracking.track('tutor_decision', { action: 'more_offer', answer: 'ask_another', how: 'button' });
    if (interruptOn && micRef.current.status === 'idle') { resumeAfterTurn.current = false; micRef.current.talk(); }
  };

  return { moreOffer, setMoreOffer, moreNext, moreMode, moreTimer, moreAbout, answeredAt, moreChips, setMore, endMore, offerMore, askAnother };
}
export type AnythingElse = ReturnType<typeof useAnythingElse>;
