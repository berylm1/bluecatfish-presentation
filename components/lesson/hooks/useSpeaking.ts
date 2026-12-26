'use client';

import { useRef, useCallback } from 'react';
import type { Variant } from '@/components/canvas/VariantOverlay';
import { describeForTutor } from '@/lib/learnerState';
import { CUE_TEXT, type CueKey } from '@/lib/canvas/cues';
import { learnerHeaders } from '@/lib/learnerSession';
import { CLASSMATES, type ClassmateId } from '@/lib/classmates';
import { playSound } from '@/lib/canvas/sounds';
import { conceptsForTutor } from '@/lib/canvas/concepts';
import { HEADS_UP_SOUND, SIMPLER_STICKS, SIMPLER_STICKS_AFTER, WAIT_LINE, WAIT_LINE_AFTER_MS } from '@/lib/settings';
import { isEnglish, t } from '@/lib/uiText';
import { HEADS_UP_MS } from '@/lib/lesson/timings';
import { SPEAKING } from '@/lib/lesson/playing';
import type { Lesson } from '@/components/lesson/hooks/useLessonSetup';
import type { Memory } from '@/components/lesson/hooks/useLessonMemory';
import type { Screen } from '@/components/lesson/hooks/useLessonSettings';
import type { Playback } from '@/components/lesson/hooks/usePlayback';
import type { Confusion } from '@/components/lesson/hooks/useConfusion';
import type { ChatLog } from '@/components/lesson/hooks/useChatLog';

/**
 * Saying things: a classmate's line, a short reply and then doing it, lines that wait their turn; and what the
 * professor is told about the slide when they answer.
 */
export function useSpeaking({ lesson, now, screen, play, conf, chatLog }: { lesson: Lesson; now: Memory; screen: Screen; play: Playback; conf: Confusion; chatLog: ChatLog }) {
  const { isStatic, deck, slideText, learnerName, betterTalk, profile } = lesson;
  const { setClassmateSaying, yourTurnRef, askTurn, micRef } = now;
  const { soundsOnRef } = screen;
  const { setToast, cuesRef, simplerAsked, alwaysSimpler, setAlwaysSimpler, tracking, playerRef, cues, alwaysSimplerRef } = play;
  const { meterForTutor } = conf;
  const { tutorBusyRef } = chatLog;
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** A classmate's short line (their voice, their chip on the slide) */
  /** "Maya has a question": two soft notes and their chip, a moment before they speak (was: they just cut in) */
  const headsUp = useCallback(async (who: ClassmateId) => {
    setToast(`${CLASSMATES[who].name} has a question`);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2500);
    if (HEADS_UP_SOUND && soundsOnRef.current) playSound('ask');
    setClassmateSaying(who);
    await new Promise((r) => setTimeout(r, HEADS_UP_MS));
  }, [setClassmateSaying, setToast, soundsOnRef]);
  const mateSays = useCallback(async (who: ClassmateId, text: string, question = false) => {
    if (question) await headsUp(who);
    setClassmateSaying(who);
    const ok = await cuesRef.current.play({ text, who });
    setClassmateSaying(null);
    return ok;
  }, [cuesRef, setClassmateSaying]);

  const say = useCallback((text: string) => {
    setToast(text);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2500);
  }, [setToast]);

  /** Simpler words, asked for again: the SIMPLER_STICKS_AFTER-th time, the rest of the lesson is simpler (once: the switch decides after) */
  const simplerStick = useCallback(() => {
    simplerAsked.current++;
    // (not in Blue Catfish, the study's lesson: it stays as it was, like the other newer parts)
    if (!SIMPLER_STICKS || isStatic || /^blue-catfish/.test(deck.lessonId) || alwaysSimpler !== null || simplerAsked.current < SIMPLER_STICKS_AFTER) return;
    setAlwaysSimpler(true);
    tracking.track('tutor_decision', { action: 'simpler_sticks', asked: simplerAsked.current });
    setTimeout(() => say(t('Simpler words from now on. You can switch it off under Simpler words.')), 2600);
    // (the ready-made reply to "simpler please" shows first)
  }, [isStatic, alwaysSimpler, tracking, say, deck.lessonId, setAlwaysSimpler, simplerAsked]);
  const switchSimpler = () => {
    const on = !alwaysSimpler;
    setAlwaysSimpler(on);
    tracking.track('tutor_decision', { action: on ? 'simpler_on' : 'simpler_off' });
    say(on ? t('Simpler words from now on.') : t('The usual words again.'));
  };

  /** Say a short reply ("Skipping ahead."), then do it. A newer reply cancels this one. */
  const act = useCallback((cue: CueKey, action: () => void) => {
    say(CUE_TEXT[cue]);
    const p = playerRef.current;
    if (SPEAKING.includes(p.status)) p.pause();
    cues.play(cue).then((ok) => { if (ok) action(); });
  }, [cues, say, playerRef]);
  const slideContext = useCallback(() => {
    const p = playerRef.current;
    const s = deck.slides[p.slideIndex];
    if (!s) return deck.title;
    const speaking = s.elements.find((e) => e.id === p.activeId);
    return `Lesson: ${deck.title}. Topic: ${s.topic ?? ''}. On screen: ${slideText(p.slideIndex)}.` +
      (speaking?.say ? ` The professor was just saying: "${speaking.say}"` : '') +
      (learnerName ? ` The learner's name is ${learnerName}; use it now and then, not in every answer.` : '') +
      // the hands-on box's answers are on screen (above): the professor helps them get there, not past it
      (yourTurnRef.current ? ' The learner is in the middle of the hands-on activity on this slide: give a hint that helps them think, never the answers.' : '') +
      (alwaysSimplerRef.current ? ' The learner asked for simpler words more than once: use short sentences and everyday words, one idea at a time.' : '') +
      describeForTutor(tracking.state()) + meterForTutor(p.slideIndex) + conceptsForTutor(deck, p.slideIndex);
  }, [deck, slideText, tracking, learnerName, meterForTutor, alwaysSimplerRef, playerRef, yourTurnRef]);

  /** The best reviewed variant slide (e.g. an authored PDF deck slide) for a topic and some words, or null. */
  // explain: also have the professor's spoken explanation of it written fresh (slower)
  const findVariant = useCallback(async (state: string, title: string, about: string, explain = false): Promise<Variant | null> => {
    try {
      const q = new URLSearchParams({ state, title, about, ...(explain ? { explain: '1' } : {}) });
      const res = await fetch(`/api/tutor/variant?${q}`, { headers: learnerHeaders(), signal: AbortSignal.timeout(explain ? 12000 : 6000) });
      return (await res.json()).variant ?? null;
    } catch {
      return null;
    }
  }, []);

  /** One of the page's own lines, in the lesson's language (recorded for English lessons, made on the spot for others) */
  const playOwn = useCallback((key: CueKey) => cuesRef.current.play(isEnglish(profile.language) ? key : { text: CUE_TEXT[key] }), [cuesRef, profile.language]);

  const waitLines = useRef(0);            // how many said (they take turns)
  const lastWait = useRef({ ended: 0, waited: 0 });
  /**
   * The professor is about to work something out (WAIT_LINE): when nothing has been said WAIT_LINE_AFTER_MS after `quiet`,
   * a short line ("Hmm, let me think about that."). Returns `ready`: await it before speaking (it calls the line off, or
   * waits for the one being said to end). Two waits in a row for one question count as one.
   */
  const holdOn = useCallback((quiet: Promise<void>, another = false): (() => Promise<void>) => {
    if (!WAIT_LINE || !betterTalk) return () => Promise.resolve();
    const my = askTurn.current;
    const carried = Date.now() - lastWait.current.ended < 500 ? lastWait.current.waited : 0;
    let over = false, from = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let line: Promise<unknown> | null = null;
    void quiet.then(() => {
      if (over) return;
      from = Date.now();
      timer = setTimeout(() => {
        // (something else is going on by now: a newer question, the lesson playing again, someone talking)
        if (over || my !== askTurn.current || SPEAKING.includes(playerRef.current.status) || cuesRef.current.saying || micRef.current.status === 'listening') return;
        const key: CueKey = another ? 'cue_waitAnother' : (['cue_wait1', 'cue_wait2', 'cue_wait3'] as const)[waitLines.current++ % 3];
        tracking.track('tutor_decision', { action: 'wait_line' });
        line = playOwn(key);
      }, Math.max(0, WAIT_LINE_AFTER_MS - carried));
    });
    return async () => {
      if (!over) {
        over = true;
        clearTimeout(timer);
        // (a line was said: the next wait starts from nothing)
        lastWait.current = { ended: Date.now(), waited: line || !from ? 0 : Date.now() - from + carried };
      }
      if (line) await line;
    };
  }, [betterTalk, askTurn, playerRef, cuesRef, micRef, tracking, playOwn]);

  /**
   * Lets the lesson finish the sentence it's in (at most a few seconds), then
   * pause; resolves once it's quiet. Resuming later replays that sentence.
   */
  const finishThenPause = useCallback((): Promise<void> => new Promise((resolve) => {
    const p = playerRef.current;
    if (SPEAKING.includes(p.status)) p.interrupt(() => resolve());
    else resolve();
  }), [playerRef]);
  /** Resolves once nobody is talking (the professor's answer, or a line) — so lines don't overlap. At most 15 s. */
  const whenQuiet = useCallback(() => new Promise<void>((resolve) => {
    const t0 = Date.now();
    const check = () => { if ((!tutorBusyRef.current && !cuesRef.current.saying) || Date.now() - t0 > 15000) resolve(); else setTimeout(check, 150); };
    check();
  }), [cuesRef, tutorBusyRef]);
  // The hands-on lines (Finn's go, the professor's replies, the praise) in turn, never over each other
  // (was: "Good catch!" and "Nice work!" both started when fixing Finn's item finished the box)
  const lineChain = useRef<Promise<unknown>>(Promise.resolve());
  const queueLine = useCallback((run: () => Promise<unknown> | void) => {
    const next = lineChain.current.then(whenQuiet).then(run).catch(() => {});
    lineChain.current = next;
    return next;
  }, [whenQuiet]);

  return { headsUp, mateSays, say, simplerStick, switchSimpler, act, slideContext, findVariant, finishThenPause, queueLine, holdOn, playOwn };
}
export type Speaking = ReturnType<typeof useSpeaking>;
