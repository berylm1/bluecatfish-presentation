'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Deck, SlideElement } from '@/lib/canvas/types';
import { speakingOrder, spokenText, topicIndexes } from '@/lib/canvas/queue';
import { currentAudio } from '@/lib/canvas/aiFields';
import { introClip, isIntroId } from '@/lib/canvas/intro';
import { learnerHeaders } from '@/lib/learnerSession';
import { voiced, voiceSpeedNow } from '@/lib/voiceSpeed';
import { TTS_WAIT_MS } from '@/lib/voice';

const AFTER_SLIDE_MS = 1500;    // pause after a slide's last clip before moving on
const SILENT_SLIDE_MS = 5000;   // a slide with nothing to say stays up this long
const DUCK_VOLUME = 0.25;       // while the professor finishes a sentence over the learner
const MAX_FINISH_S = 6;         // never keep talking more than this after being interrupted

// 'finishing' = interrupted: ducked, completing the current sentence, then pauses
export type PlayerStatus = 'loading' | 'playing' | 'finishing' | 'paused' | 'waiting' | 'finished';

/**
 * When the sentence being spoken at `t` ends, in seconds. Sentence times are
 * estimated from their share of the text (speech is close to even-paced),
 * so the professor stops at a sentence end instead of mid-word.
 */
/** A text split into sentences (keeps the punctuation and trailing space). */
export function splitSentences(text: string): string[] {
  return text.match(/[^.!?]+(?:[.!?]+["')\]]*|$)\s*/g)?.filter((s) => s.trim()) ?? [text];
}

/** Where each sentence ends, as a share (0-1) of the clip. Speech is close to even-paced. */
export function sentenceStops(text: string): number[] {
  const sentences = splitSentences(text);
  const total = sentences.reduce((n, s) => n + s.length, 0) || 1;
  let chars = 0;
  return sentences.map((s) => (chars += s.length) / total);
}

/**
 * When the sentence being spoken at `t` ends, in seconds, so an interrupted
 * professor stops at a sentence end instead of mid-word.
 */
export function sentenceEnd(text: string, t: number, duration: number): number {
  if (!Number.isFinite(duration) || duration <= 0) return t + 3;
  for (const share of sentenceStops(text)) {
    const end = share * duration;
    if (end > t + 0.25) return Math.min(end, t + MAX_FINISH_S, duration);
  }
  return Math.min(duration, t + MAX_FINISH_S);
}

/** When the sentence being spoken at `t` started, in seconds (to replay it after an interruption). */
export function sentenceStart(text: string, t: number, duration: number): number {
  if (!Number.isFinite(duration) || duration <= 0) return 0;
  let start = 0;
  for (const share of sentenceStops(text)) {
    const end = share * duration;
    if (end > t + 0.05) break;   // this sentence runs past t: it's the one being spoken
    start = end;
  }
  return Math.min(start, Math.max(0, duration - 0.1));
}

type Pos = {
  slide: number;
  clip: number;               // index into the slide's speaking order
  mode: 'normal' | 'plain';   // plain = the "simpler please" version of this clip
  token: number;              // bumped to (re)start playback at this position
};

// Clips without a pre-made file are spoken live through /api/tts and cached per text
/** A clip playing with no progress this long is let go (said live instead, or skipped) */
const STALL_MS = 15_000;

export async function liveClip(text: string, simple: boolean): Promise<string | null> {
  try {
    const res = await fetch('/api/tts', {
      method: 'POST',
      headers: learnerHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ text, simple }),
      signal: AbortSignal.timeout(TTS_WAIT_MS),   // (the whole download: no answer in time → the words as captions, and on)
    });
    if (!res.ok) return null;
    return URL.createObjectURL(await res.blob());
  } catch {
    return null;
  }
}

/**
 * Plays a canvas deck: each slide's elements in speaking order, then the next
 * slide after a short pause. Exposes the controls the page and voice commands use.
 */
export function useDeckPlayer(
  deck: Deck,
  started: boolean,
  opts: {
    /**
     * Asked before moving on by itself from slide `from` to `to` (`to` past the
     * end = the lesson is over). true → stop there, paused, and call onHold
     * instead (e.g. the self-check between topics). Commands never ask.
     */
    holdBefore?: (from: number, to: number) => boolean;
    onHold?: (from: number, to: number) => void;
    /**
     * Asked when an element's clip is over: true → stop there, paused, and
     * call onWait (a hands-on box: the learner's turn). The page carries on
     * with nextClip() when they're done.
     */
    waitAfter?: (el: SlideElement) => boolean;
    onWait?: (el: SlideElement) => void;
    /** The slide to start on (a preview from the editor's current slide) */
    startAt?: number;
    /** Asked as a clip starts in its usual words: true → its plain version instead (a learner who's been confused) */
    plainFirst?: (el: SlideElement) => boolean;
    /** Extra time after a slide's last clip before moving on (ms; a learner who's been confused: a little slower) */
    extraPause?: () => number;
  } = {},
) {
  const optsRef = useRef(opts);
  optsRef.current = opts;
  const [pos, setPos] = useState<Pos>(() => ({ slide: Math.max(0, Math.min(opts.startAt ?? 0, deck.slides.length - 1)), clip: 0, mode: 'normal', token: 0 }));
  const [status, setStatus] = useState<PlayerStatus>('loading');
  const [playing, setPlaying] = useState<Pos['mode']>('normal');   // the version being said (plainFirst can turn a usual clip plain)
  const statusRef = useRef(status);
  statusRef.current = status;
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cacheRef = useRef(new Map<string, Promise<string | null>>());
  const textRef = useRef('');                          // words of the clip playing now
  const holdRef = useRef<(() => void) | null>(null);   // set while finishing a sentence: runs once stopped
  const finishTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const afterSlideRef = useRef<{ slide: number; due: number } | null>(null);   // the pause after a slide: which slide, and when it ends
  const stallTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);   // the playing clip's watchdog (STALL_MS)
  const pausedRef = useRef(false);   // pause asked for; a clip that finishes loading waits
  // Interrupted mid-sentence: where that sentence began. The learner talked
  // over it (it was ducked), so resume plays it again from there.
  const replayRef = useRef<number | null>(null);
  // Waiting for the learner (waitAfter): resume doesn't skip past it, only nextClip / a move does
  const waitingRef = useRef(false);
  // Slides whose topic introduction has played (this run of the lesson)
  const introsHeard = useRef(new Set<string>());
  // The position (by token) jumpTo asked to start without saying it: straight to the learner's turn
  const quietToken = useRef(-1);
  // Parts heard to their end ("slide:element"), and the furthest slide reached: what the study's skip lock goes by
  // (Next part only once this part has played; no jumping ahead of where the lesson has got to)
  const heardRef = useRef(new Set<string>());
  const furthestRef = useRef(0);

  // A topic's first slide opens with its introduction (lib/canvas/intro.ts), played like the slide's first clip
  const orders = useMemo(() => deck.slides.map((s, i) => {
    const intro = introClip(deck.slides, i);
    return intro ? [intro, ...speakingOrder(s)] : speakingOrder(s);
  }), [deck]);
  const topics = useMemo(() => topicIndexes(deck.slides), [deck]);
  const order = orders[pos.slide] ?? [];
  const current: SlideElement | null = order[Math.min(pos.clip, order.length - 1)] ?? null;
  const speaking = status === 'playing' || status === 'loading' || status === 'paused' || status === 'finishing';

  const clipUrl = useCallback((el: SlideElement, mode: Pos['mode']) => {
    // A pre-made clip only if it says exactly the current words (edited words get a new clip on save)
    const premade = currentAudio(el, mode);
    if (premade) return Promise.resolve<string | null>(premade);
    // No plain version yet (it's written when the slide is saved): replay the clip calmly
    const text = mode === 'plain' ? el.plain?.trim() || spokenText(el) : spokenText(el);
    const key = `${mode}|${text}`;
    let p = cacheRef.current.get(key);
    if (!p) {
      p = liveClip(text, mode === 'plain');
      cacheRef.current.set(key, p);
      p.then((url) => { if (!url) cacheRef.current.delete(key); });   // retry next time
    }
    return p;
  }, []);

  const goToSlide = useCallback((slide: number) => {
    if (slide < 0) return;
    // A topic's introduction plays the first time the learner gets there, not
    // again when they come back to it (⏮, "go back"): start after it then
    const s = deck.slides[slide];
    const heard = !!s && introsHeard.current.has(s.id) && isIntroId(orders[slide]?.[0]?.id);
    afterSlideRef.current = null;   // (a slide gone to on purpose: its pause is a fresh one, also when it's the same slide again)
    // Past the last slide = the end; the position moves there too, so a clip
    // still finishing can't carry the deck on
    setPos((p) => ({ slide: Math.min(slide, deck.slides.length), clip: heard ? 1 : 0, mode: 'normal', token: p.token + 1 }));
  }, [deck.slides, orders]);

  // Play whatever is at the current position
  useEffect(() => {
    if (!started) return;
    if (pos.slide >= deck.slides.length) {
      setStatus('finished');
      return;
    }
    let cancelled = false;
    furthestRef.current = Math.max(furthestRef.current, pos.slide);
    pausedRef.current = false;   // a new position always plays
    replayRef.current = null;    // (and has nothing to replay)
    waitingRef.current = false;
    const clear = () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = null;
      audioRef.current?.pause();
      audioRef.current = null;
      if (finishTimerRef.current) clearInterval(finishTimerRef.current);
      finishTimerRef.current = null;
      if (stallTimerRef.current) clearInterval(stallTimerRef.current);
      stallTimerRef.current = null;
      holdRef.current = null;
    };

    if (pos.clip >= order.length) {
      setStatus('waiting');
      // The pause after a slide ends when it was first due: Next pressed again during it doesn't start it over.
      // (was: each press did, so Next pressed about once a second kept the lesson on the slide for as long as
      // it went on: a test script did just that, and a child hammering Next would too)
      const wait = (order.length ? AFTER_SLIDE_MS : SILENT_SLIDE_MS) + Math.max(0, Math.min(3000, optsRef.current.extraPause?.() ?? 0));
      if (afterSlideRef.current?.slide !== pos.slide) afterSlideRef.current = { slide: pos.slide, due: Date.now() + wait };
      timerRef.current = setTimeout(() => {
        const to = pos.slide + 1;
        if (optsRef.current.holdBefore?.(pos.slide, to)) {
          pausedRef.current = true;
          setStatus('paused');
          optsRef.current.onHold?.(pos.slide, to);
        } else {
          goToSlide(to);
        }
      }, Math.max(0, afterSlideRef.current.due - Date.now()));
      return () => { cancelled = true; clear(); };
    }
    afterSlideRef.current = null;   // (back in the slide: its next pause is a fresh one)

    const el = order[pos.clip];
    // A hands-on box jumped to quietly (the learner already gets it): no instructions, their turn at once
    if (quietToken.current === pos.token && optsRef.current.waitAfter?.(el)) {
      waitingRef.current = true;
      pausedRef.current = true;
      setStatus('paused');
      optsRef.current.onWait?.(el);
      return () => { cancelled = true; clear(); };
    }
    if (isIntroId(el.id)) introsHeard.current.add(deck.slides[pos.slide].id);
    setStatus('loading');
    const mode: Pos['mode'] = pos.mode === 'normal' && !isIntroId(el.id) && optsRef.current.plainFirst?.(el) ? 'plain' : pos.mode;
    setPlaying(mode);
    textRef.current = mode === 'plain' ? el.plain?.trim() || spokenText(el) : spokenText(el);
    clipUrl(el, mode).then((url) => {
      if (cancelled) return;
      const next = () => {
        if (cancelled) return;
        heardRef.current.add(`${pos.slide}:${el.id}`);
        // Interrupted and the clip ran out while finishing its sentence: stop here
        if (holdRef.current) { stopFinishing(); return; }
        // The learner's turn (a hands-on box): wait here until the page says go on
        if (optsRef.current.waitAfter?.(el)) {
          waitingRef.current = true;
          pausedRef.current = true;
          setStatus('paused');
          optsRef.current.onWait?.(el);
          return;
        }
        // After a plain version, carry on with the slide's next clip
        setPos((p) => ({ ...p, clip: p.clip + 1, mode: 'normal' }));
      };
      if (!url) {
        // No audio (text to speech failed or was rate-limited). Was: skip
        // straight on, even while paused, so a lesson paused for a question
        // jumped ahead and talked over the answer, and offline a slide
        // flashed by in silence. Now: paused → stay (resume tries again);
        // otherwise show the words (caption) for a reading-time pause.
        audioRef.current = null;   // so resume retries this clip, not the one before
        if (pausedRef.current) return;
        setStatus('playing');
        const words = textRef.current.split(/\s+/).filter(Boolean).length;
        timerRef.current = setTimeout(next, Math.min(12000, Math.max(2000, (words * 350) / voiceSpeedNow())));
        return;
      }
      // A clip that plays but goes nowhere (its file never arrives, and no error comes either): after STALL_MS it's
      // let go, like one that failed. Was: the lesson waited for it for good, and Next stayed off (the part was never heard)
      const watch = (a: HTMLAudioElement, onStall: () => void) => {
        if (stallTimerRef.current) clearInterval(stallTimerRef.current);
        let at = -1, since = Date.now();
        stallTimerRef.current = setInterval(() => {
          if (cancelled || audioRef.current !== a) return;
          // (paused, by the learner or the page, or over: not stuck)
          if (a.paused || a.ended || pausedRef.current || a.currentTime !== at) { at = a.currentTime; since = Date.now(); return; }
          if (Date.now() - since < STALL_MS) return;
          if (stallTimerRef.current) clearInterval(stallTimerRef.current);
          stallTimerRef.current = null;
          a.onended = null; a.onerror = null;
          a.pause(); a.removeAttribute('src'); a.load();   // (lets go of the download that never came)
          onStall();
        }, 1000);
      };
      // A stored clip that won't load (deleted, moved): the same words said live instead (was: skipped, so the
      // professor jumped over that part in silence). Once; a live clip that fails goes on as before.
      let fellBack = false;
      const sayLive = () => {
        if (cancelled || fellBack) return;
        fellBack = true;
        liveClip(textRef.current, mode === 'plain').then((live) => {
          if (cancelled) return;
          if (!live) { next(); return; }
          const again = voiced(new Audio(live));
          audioRef.current = again;
          again.onended = next;
          again.onerror = next;
          watch(again, next);
          if (pausedRef.current) return;
          again.play().then(() => { if (!cancelled) setStatus('playing'); }).catch(next);
        });
      };
      const stored = !url.startsWith('blob:');
      const audio = voiced(new Audio(url));
      audioRef.current = audio;
      audio.onended = next;
      audio.onerror = stored ? sayLive : next;
      watch(audio, stored ? sayLive : next);
      // Paused (or interrupted) while the clip was loading: keep it ready, don't start it
      if (pausedRef.current) return;
      // (a clip that can't load also rejects play(): onerror says it live; any other refusal goes on)
      audio.play().then(() => { if (!cancelled) setStatus('playing'); }).catch((e) => { if (!(stored && e?.name === 'NotSupportedError')) next(); });
      // Get the following clip ready while this one plays
      const following = order[pos.clip + 1] ?? orders[pos.slide + 1]?.[0];
      if (following) clipUrl(following, 'normal');
    });
    return () => { cancelled = true; clear(); };
    // pos.token restarts the same position (repeat, simpler, resume after a pause)
  }, [started, pos, order, orders, clipUrl, goToSlide, deck.slides.length]);

  const clampedClip = Math.max(0, Math.min(pos.clip, order.length - 1));
  const getAudio = useCallback(() => audioRef.current, []);   // stable, so followers don't restart

  /** End of "finishing": pause where the sentence ended and hand over to the learner. */
  function stopFinishing() {
    if (finishTimerRef.current) clearInterval(finishTimerRef.current);
    finishTimerRef.current = null;
    const audio = audioRef.current;
    if (audio) { audio.pause(); audio.volume = 1; }
    const done = holdRef.current;
    holdRef.current = null;
    pausedRef.current = true;
    setStatus('paused');
    done?.();
  }

  const controls = useMemo(() => ({
    nextClip: () => setPos((p) => ({ ...p, clip: p.clip + 1, mode: 'normal', token: p.token + 1 })),
    nextSlide: () => goToSlide(pos.slide + 1),
    prevSlide: () => goToSlide(Math.max(0, pos.slide - 1)),
    /** Back a part: the one before on this slide, else the previous slide's last (a topic introduction already heard is passed over) */
    prevClip: () => setPos((p) => {
      const here = orders[p.slide] ?? [];
      const at = Math.min(p.clip, here.length);
      const first = isIntroId(here[0]?.id) ? 1 : 0;
      if (at > first) return { ...p, clip: at - 1, mode: 'normal', token: p.token + 1 };
      if (p.slide <= 0) return { ...p, clip: Math.min(first, Math.max(0, here.length - 1)), mode: 'normal', token: p.token + 1 };
      const before = orders[p.slide - 1] ?? [];
      return { slide: p.slide - 1, clip: Math.max(0, before.length - 1), mode: 'normal', token: p.token + 1 };
    }),
    goToSlide,
    nextTopic: () => {
      const i = topics.findIndex((t, idx) => idx > pos.slide && t > topics[pos.slide]);
      goToSlide(i === -1 ? deck.slides.length : i);
    },
    repeat: () => setPos((p) => ({ ...p, clip: clampedClip, mode: 'normal', token: p.token + 1 })),
    // (an introduction has no plain version: it's said again as it is)
    simplify: () => setPos((p) => ({ ...p, clip: clampedClip, mode: isIntroId(order[clampedClip]?.id) ? 'normal' : 'plain', token: p.token + 1 })),
    pause: () => {
      replayRef.current = null;   // a plain pause picks up exactly where it stopped
      if (timerRef.current) clearTimeout(timerRef.current);
      if (finishTimerRef.current) clearInterval(finishTimerRef.current);
      holdRef.current = null;
      pausedRef.current = true;
      audioRef.current?.pause();
      setStatus('paused');
    },
    /**
     * Like pause, but resume() doesn't pick up again: only a move does (nextClip, skipPast, a slide).
     * A hands-on box finished before its turn: the professor stops while the praise is said.
     */
    hold: () => {
      replayRef.current = null;
      if (timerRef.current) clearTimeout(timerRef.current);
      if (finishTimerRef.current) clearInterval(finishTimerRef.current);
      holdRef.current = null;
      pausedRef.current = true;
      waitingRef.current = true;
      audioRef.current?.pause();
      setStatus('paused');
    },
    /** No longer waiting for the learner (waitAfter): resume() goes on again, from what was said last */
    release: () => { waitingRef.current = false; },
    /** On past the rest of this slide (what comes after it decides: the next slide, or a topic's end) */
    endSlide: () => setPos((p) => ({ ...p, clip: order.length, mode: 'normal', token: p.token + 1 })),
    /** To an element on this slide; quiet: a hands-on box without its instructions (straight to the learner's turn) */
    jumpTo: (id: string, quiet = false) => {
      const at = order.findIndex((e) => e.id === id);
      if (at < 0) return;
      setPos((p) => {
        if (quiet) quietToken.current = p.token + 1;
        return { ...p, clip: at, mode: 'normal', token: p.token + 1 };
      });
    },
    /** Where an element is said on this slide (its clip number), or -1 */
    clipOf: (id: string) => order.findIndex((e) => e.id === id),
    /** On to what comes after an element on this slide (its own clip and anything before it are skipped) */
    skipPast: (id: string) => {
      const at = order.findIndex((e) => e.id === id);
      setPos((p) => ({ ...p, clip: Math.max(p.clip, at) + 1, mode: 'normal', token: p.token + 1 }));
    },
    resume: () => {
      if (statusRef.current !== 'paused' && !pausedRef.current) return;
      // Still the learner's turn (after a question, or ▶): stay, it's the hands-on box that moves the lesson on
      if (waitingRef.current) return;
      pausedRef.current = false;
      const audio = audioRef.current;
      const replayAt = replayRef.current;
      replayRef.current = null;
      if (audio && replayAt !== null) {
        // back after an interruption: say the sentence that was talked over again
        audio.currentTime = replayAt;
        audio.volume = 1;
        audio.play().then(() => setStatus('playing')).catch(() => {});
      } else if (audio && audio.ended) {
        // stopped right at the end of a clip: carry on with the next one
        setPos((p) => ({ ...p, clip: p.clip + 1, mode: 'normal', token: p.token + 1 }));
      } else if (audio && audio.paused) {
        audio.volume = 1;
        audio.play().then(() => setStatus('playing')).catch(() => {});
      } else {
        setPos((p) => ({ ...p, token: p.token + 1 }));   // was between clips: pick up again
      }
    },
    /**
     * The learner started talking: duck the professor, let the current
     * sentence finish (at most a few seconds), then pause and call onStopped.
     * Not speaking right now → pauses at once.
     */
    interrupt: (onStopped?: () => void) => {
      const audio = audioRef.current;
      if (statusRef.current === 'finishing') { holdRef.current = onStopped ?? holdRef.current; return; }
      if (statusRef.current !== 'playing' || !audio || audio.paused) {
        if (timerRef.current) clearTimeout(timerRef.current);
        pausedRef.current = true;
        audio?.pause();
        setStatus('paused');
        onStopped?.();
        return;
      }
      holdRef.current = onStopped ?? (() => {});
      replayRef.current = sentenceStart(textRef.current, audio.currentTime, audio.duration);
      audio.volume = DUCK_VOLUME;
      setStatus('finishing');
      const stopAt = sentenceEnd(textRef.current, audio.currentTime, audio.duration);
      finishTimerRef.current = setInterval(() => {
        if (audio.currentTime >= stopAt - 0.05) stopFinishing();
      }, 50);
    },
    restart: () => {
      setStatus('loading');
      introsHeard.current.clear();
      heardRef.current.clear();
      furthestRef.current = 0;
      setPos((p) => ({ slide: 0, clip: 0, mode: 'normal', token: p.token + 1 }));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [goToSlide, pos.slide, topics, deck.slides.length, clampedClip, order, orders]);

  return {
    slideIndex: Math.min(pos.slide, deck.slides.length - 1),
    clipIndex: pos.clip,
    clipCount: order.length,
    mode: pos.mode,   // (plain: the learner asked for it, "simpler please": the slide focuses on the box)
    /** The plain words are being said (asked for, or plainFirst): no laser marks, they're for the usual words */
    plainWords: speaking && playing === 'plain',
    topicIndex: topics[Math.min(pos.slide, deck.slides.length - 1)] ?? 0,
    topicCount: (topics[topics.length - 1] ?? 0) + 1,
    activeId: speaking ? current?.id ?? null : null,
    /** Words of the clip being spoken (for the transcript), and its audio for timing */
    captionText: speaking && current ? (playing === 'plain' ? current.plain?.trim() || spokenText(current) : spokenText(current)) : '',
    getAudio,
    /** This part has played to its end once (or the slide has nothing left to say): the skip lock lets Next part through */
    heard: pos.clip >= order.length || !current || heardRef.current.has(`${pos.slide}:${current.id}`),
    /** The furthest slide the lesson has got to (the skip lock: no jumping past it) */
    furthest: () => furthestRef.current,
    status,
    ...controls,
  };
}
