'use client';

import { useEffect } from 'react';
import { CUE_TEXT } from '@/lib/canvas/cues';
import { BACK_AGAIN_S } from '@/lib/settings';
import type { Lesson } from '@/components/lesson/hooks/useLessonSetup';
import type { Memory } from '@/components/lesson/hooks/useLessonMemory';
import type { Playback } from '@/components/lesson/hooks/usePlayback';
import type { Confusion } from '@/components/lesson/hooks/useConfusion';
import type { ChatLog } from '@/components/lesson/hooks/useChatLog';
import type { Speaking } from '@/components/lesson/hooks/useSpeaking';
import type { Floor } from '@/components/lesson/hooks/useFloor';
import type { Answers } from '@/components/lesson/hooks/useAnswers';
import type { SectionCheck } from '@/components/lesson/hooks/useSectionCheck';

/**
 * Moving through the lesson: Back, Next, Resume, and the keyboard.
 */
export function useMoves({ lesson, now, play, conf, chatLog, speech, floor, answers, section }: { lesson: Lesson; now: Memory; play: Playback; conf: Confusion; chatLog: ChatLog; speech: Speaking; floor: Floor; answers: Answers; section: SectionCheck }) {
  const { started, isStatic } = lesson;
  const { finnBusy, finnTurn, yourTurnRef } = now;
  const { variant, tutor, cues, playerRef, skipLock, player, selfCheck } = play;
  const { feel } = conf;
  const { tutorBusyRef } = chatLog;
  const { say, simplerStick } = speech;
  const { finnVerdict, takeOverFromFinn } = floor;
  const { closeVariant, confused } = answers;
  const { cancelAnswer, answerSelfCheck, replayOffer, answerReplay } = section;

  /**
   * ▶ Resume (the button, Space): the lesson goes on, and whatever is talking now stops first: the
   * professor's answer, or Finn's turn. Was: the answer went on and the slide's audio started over it.
   */
  function resumeLesson() {
    if (variant?.variant === 'answer') { closeVariant(); return; }   // answer slides up: like "Back to the lesson" (on to what's next)
    if (finnBusy.current) { finnVerdict(null, 'button'); takeOverFromFinn(); finnTurn.current++; finnBusy.current = false; }
    if (tutorBusyRef.current || tutor.speaking || tutor.thinking) cancelAnswer();
    cues.stop();
    playerRef.current.resume();
  }
  /** ⏮ / ←: back a slide (into the meter: maybe unclear, maybe just curious) */
  // ⏮ Back, like a music player: this part from its start; pressed again (or early in the part), the part before
  // (was: Previous slide, the whole slide over again)
  /** The learner moves the lesson themselves (⏮ ⏭): a classmate's turn, a discussion or an answer going on is over (was: only on a change of slide, so ⏮ on the same slide left its answer box up and the classmates waiting for good) */
  function settleTurn() {
    if (finnBusy.current) { finnVerdict(null, 'button'); takeOverFromFinn(); finnTurn.current++; finnBusy.current = false; }
    if (tutorBusyRef.current || tutor.speaking || tutor.thinking) cancelAnswer();
    cues.stop();
  }
  function goBack() {
    // an answer or "another way" slide is up: back to the lesson (it picks up where it was)
    if (variant) { closeVariant(); return; }
    settleTurn();
    const p = playerRef.current;
    const a = p.getAudio();
    const early = !a || !Number.isFinite(a.currentTime) || a.currentTime < BACK_AGAIN_S;
    if (!early || yourTurnRef.current) { feel('again'); p.repeat(); return; }
    feel('went_back', { slide: p.slideIndex, box: null });
    p.prevClip();
  }
  const canSkipPart = !skipLock || player.heard;
  const hearFirst = () => { say(CUE_TEXT.cmd_hearFirst); };
  /** ⏭ ⏩ / →: skipping ahead (into the meter, apart: disengagement, not confusion) */
  function skipTo(move: () => void, part = true) {
    if (skipLock && (part ? !playerRef.current.heard : playerRef.current.slideIndex + 1 > playerRef.current.furthest())) { hearFirst(); return; }
    settleTurn();
    feel('skip');
    move();
  }

  // Keyboard: → next clip, Shift+→ / PageDown next slide, ← previous slide,
  // space pause/resume, R repeat, S simpler
  useEffect(() => {
    if (!started) return;
    const onKey = (e: KeyboardEvent) => {
      // Typing, or keys meant for a control (Space on a button, a hands-on box): not lesson shortcuts
      const t = e.target as HTMLElement | null;
      // The self-check: 1 got it, 2 kind of, 3 lost me
      if (selfCheck && !variant && ['1', '2', '3'].includes(e.key) && t?.tagName !== 'INPUT') { answerSelfCheck(e.key === '1' ? 'got' : e.key === '2' ? 'kind' : 'lost'); return; }
      if (replayOffer && !variant && ['y', 'n'].includes(e.key.toLowerCase()) && t?.tagName !== 'INPUT') { answerReplay(e.key.toLowerCase() === 'y', 'button'); return; }
      if (t && (['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) || t.closest?.('[data-activity]'))) return;
      if (t?.tagName === 'BUTTON' && (e.key === ' ' || e.key === 'Enter')) return;   // the button's own click (was: clicked AND pause/resume)
      if (e.key === 'ArrowRight' && e.shiftKey) skipTo(player.nextSlide, false);
      else if (e.key === 'ArrowRight') skipTo(player.nextClip);
      else if (e.key === 'PageDown') skipTo(player.nextSlide, false);
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') goBack();
      else if (e.key === ' ') { e.preventDefault(); if (player.status === 'paused') resumeLesson(); else player.pause(); }
      else if (e.key.toLowerCase() === 'r') { settleTurn(); feel('again'); player.repeat(); }
      else if (e.key.toLowerCase() === 's' && !isStatic) { settleTurn(); feel('simpler'); player.simplify(); simplerStick(); }
      else if (e.key.toLowerCase() === 'l' && !isStatic) confused();
      else return;
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [started, player, confused, selfCheck, variant, answerSelfCheck, replayOffer, answerReplay, feel]);

  return { resumeLesson, goBack, canSkipPart, skipTo, settleTurn };
}
export type Moves = ReturnType<typeof useMoves>;
