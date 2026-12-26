'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ActivityHints, ActivityMistake } from '@/components/canvas/Activity';
import { HINT_KINDS, readyHints, rung, type HintAsk, type Hints, type OnItem } from '@/lib/canvas/hintLadder';
import { learnerHeaders } from '@/lib/learnerSession';
import type { Lesson } from '@/components/lesson/hooks/useLessonSetup';
import type { Memory } from '@/components/lesson/hooks/useLessonMemory';
import type { Playback } from '@/components/lesson/hooks/usePlayback';
import type { Confusion } from '@/components/lesson/hooks/useConfusion';
import type { Speaking } from '@/components/lesson/hooks/useSpeaking';

/** Slower than this, and a ready-made hint is shown */
const HINT_WAIT_MS = 5000;

/** The hint on the screen: for which box and item, how big, and its words ('' while it's being written) */
export type ShownHint = { box: string; item: string; step: 'small' | 'big'; text: string; label: string; /** The professor explained this one already: nothing bigger is left */ top?: boolean };

/**
 * The hint ladder (HINT_LADDER): stuck on one item of a hands-on box, a small hint, then a bigger one, then the professor
 * explains it (useHandsOn's part: `explain`). Wrong moves climb it (the small hint is only shown, not said), and so does
 * the Hint button. Both hints are written in one go (/api/tutor/practice), so the second is there at once.
 */
export function useHintLadder({ lesson, now, play, conf, speech }: { lesson: Lesson; now: Memory; play: Playback; conf: Confusion; speech: Speaking }) {
  const { deck, hintLadder: on, slideText } = lesson;
  const { yourTurn, yourTurnRef, hintWanted, setActivityHint, mapUp } = now;
  const { tracking, playerRef, cuesRef, player } = play;
  const { feel } = conf;
  const { queueLine } = speech;
  const { track } = tracking;
  const [shown, setShown] = useState<ShownHint | null>(null);
  const shownRef = useRef(shown);
  const show = useCallback((h: ShownHint | null) => { shownRef.current = h; setShown(h); }, []);
  const asks = useRef(new Map<string, (last?: string) => OnItem | null>());   // box → which item the learner is on
  const times = useRef(new Map<string, number>());                            // box|item → times stuck on it
  const tried = useRef(new Map<string, string[]>());                          // box|item → what they chose for it
  const written = useRef(new Map<string, Promise<Hints>>());                  // box|item → its two hints
  const lastItem = useRef<{ box: string; item: string } | null>(null);        // the one hinted at, or got wrong, last
  const explainRef = useRef<(box: string, at: OnItem, chosen: string, times: number) => boolean>(() => false);

  const activity = useCallback((id: string) => {
    const el = deck.slides[playerRef.current.slideIndex]?.elements.find((e) => e.id === id);
    return el?.type === 'activity' && HINT_KINDS.includes(el.kind) ? el : null;
  }, [deck, playerRef]);

  /** One step up for this item: the hint is shown (and said, but for the first after a wrong move), or it's explained */
  const up = useCallback((id: string, at: OnItem, how: 'wrong' | 'button') => {
    const el = activity(id);
    if (!el) return;
    const key = `${id}|${at.item}`;
    const n = (times.current.get(key) ?? 0) + 1;
    times.current.set(key, n);
    lastItem.current = { box: id, item: at.item };
    const soFar = tried.current.get(key) ?? [];
    let step = rung(n);
    let top = false;
    track('tutor_decision', { action: 'hint_step', step, how, item: at.item.slice(0, 80) });
    if (step === 'explain') {
      if (explainRef.current(id, at, soFar[soFar.length - 1] ?? '', n)) { show(null); return; }
      step = 'big'; top = n > 3;   // (explained already, or the professor is busy: the bigger hint again, and the hand)
      if (how === 'button') setActivityHint((h) => h + 1);
    }
    const items = el.items ?? [];
    const first = (s?: string) => (s ?? '').split('|')[0].trim();
    const ask: HintAsk = {
      ...at, kind: el.kind, prompt: el.prompt ?? '', tried: soFar,
      choices: el.kind === 'sort' ? el.groups ?? []
        : el.kind === 'match' ? items.map((i) => i.back ?? '').filter(Boolean)
          : el.kind === 'blank' && el.groups?.length ? [...items.map((i) => first(i.back)), ...el.groups]
            : el.kind === 'order' ? items.slice(0, Math.max(0, items.findIndex((i) => i.text === at.item))).map((i) => i.text) : [],
    };
    // the item's name goes with the hint, where it's short and says nothing (never the next step)
    const label = (el.kind === 'sort' || el.kind === 'match' || el.kind === 'cards') && at.item.length <= 40 ? at.item : '';
    const mine: ShownHint = { box: id, item: at.item, step, text: '', label, top };
    show(how === 'button' ? mine : shownRef.current?.item === at.item && shownRef.current.box === id ? shownRef.current : null);
    let hints = written.current.get(key);
    if (!hints) {
      hints = fetch('/api/tutor/practice', {
        method: 'POST', headers: learnerHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ kind: 'steps', ask, slide: slideText(playerRef.current.slideIndex).slice(0, 1500) }), signal: AbortSignal.timeout(HINT_WAIT_MS),
      }).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((d) => ({ small: String(d?.small ?? ''), big: String(d?.big ?? '') }));
      written.current.set(key, hints);
    }
    const say = step === 'big' || how === 'button';
    void hints.then((h) => {
      // (meanwhile: they got it, moved on, or are a step further)
      if (times.current.get(key) !== n || lastItem.current?.item !== at.item || lastItem.current.box !== id) return;
      const text = h[step as 'small' | 'big'] || readyHints(ask)[step as 'small' | 'big'];
      show({ ...mine, text });
      if (!say) return;
      queueLine(() => (yourTurnRef.current === id && !mapUp.current && shownRef.current?.text === text ? cuesRef.current.play({ text }) : undefined));
    });
  }, [activity, track, show, setActivityHint, slideText, playerRef, queueLine, yourTurnRef, cuesRef, mapUp]);

  /** A wrong move (`at`: the item it was about; in "tap in order", the step that comes next) */
  const wrong = useCallback((id: string, m: ActivityMistake) => {
    const el = activity(id);
    if (!el) return;
    const item = el.kind === 'order' ? m.correct : m.item;
    const exact = asks.current.get(id)?.(item);   // (a typed answer: every accepted form of it, not only the first)
    const key = `${id}|${item}`;
    tried.current.set(key, [...(tried.current.get(key) ?? []), m.chosen].slice(-4));
    up(id, { item, correct: exact?.item === item ? exact.correct : m.correct }, 'wrong');
  }, [activity, up]);

  /** The Hint button (or "give me a hint"): false when there's nothing to hint at */
  const askHint = useCallback((): boolean => {
    const id = yourTurnRef.current;
    if (!on || !id || !activity(id)) return false;
    const last = lastItem.current?.box === id ? lastItem.current.item : undefined;
    const at = asks.current.get(id)?.(last);
    if (!at) return false;
    feel('hint', { box: id });
    cuesRef.current.stop();   // (the last hint, still being said)
    up(id, at, 'button');
    return true;
  }, [on, yourTurnRef, activity, feel, cuesRef, up]);
  hintWanted.current = askHint;

  const closeHint = useCallback(() => {
    if (shownRef.current && cuesRef.current.saying) cuesRef.current.stop();
    show(null);
  }, [show, cuesRef]);
  /** A fresh start on these boxes (the slide comes up again), or on all of them (the lesson starts over) */
  const forget = useCallback((ids?: string[]) => {
    if (!ids) { times.current.clear(); tried.current.clear(); lastItem.current = null; show(null); return; }
    for (const map of [times.current, tried.current]) for (const k of [...map.keys()]) if (ids.some((id) => k.startsWith(`${id}|`))) map.delete(k);
  }, [show]);
  const steppedPast = useCallback((id: string) => { if (shownRef.current?.box === id) show(null); if (lastItem.current?.box === id) lastItem.current = null; }, [show]);

  // Another slide, or the box's turn is over: its hint goes
  useEffect(() => { show(null); lastItem.current = null; }, [player.slideIndex, show]);
  useEffect(() => { if (!yourTurn) { show(null); lastItem.current = null; } }, [yourTurn, show]);

  const boxes: ActivityHints = useMemo(() => ({
    on,
    onNow: (id, ask) => { if (ask) asks.current.set(id, ask); else asks.current.delete(id); },
    onGot: (id, item) => {
      // right: its hint goes (and one still being said)
      if (lastItem.current?.box === id && lastItem.current.item === item) lastItem.current = null;
      if (shownRef.current?.box === id && shownRef.current.item === item) closeHint();
    },
  }), [on, closeHint]);

  const box = yourTurn && on ? activity(yourTurn) : null;
  return {
    on, boxes, wrong, askHint, closeHint, forget, steppedPast, explainRef,
    hint: shown,
    /** The Hint button is there (this box has something to hint at) */
    canHint: !!box,
  };
}
export type HintLadder = ReturnType<typeof useHintLadder>;
