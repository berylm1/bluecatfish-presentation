'use client';

import { useRef, useCallback, useEffect } from 'react';
import { shownWords } from '@/lib/canvas/queue';
import { isIntroId } from '@/lib/canvas/intro';
import { signals } from '@/lib/signals';
import { snapshotPoints, type ConfusionLevel, type ConfusionSignal, type Where } from '@/lib/confusion';
import type { Lesson } from '@/components/lesson/hooks/useLessonSetup';
import type { Memory } from '@/components/lesson/hooks/useLessonMemory';
import type { Playback } from '@/components/lesson/hooks/usePlayback';

/**
 * The confusion meter at work (the scoring itself: lib/confusion.ts): what the learner does goes in (feel), what they
 * struggled with is noted (noteStruggle), and each topic's result is logged.
 */
export function useConfusion({ lesson, now, play }: { lesson: Lesson; now: Memory; play: Playback }) {
  const { deck, topicOf, started } = lesson;
  const { meter } = now;
  const { playerRef, tracking, player } = play;
  // What the learner struggled with, per topic (a hands-on item they kept getting wrong, the slide they were lost on):
  // the classmates' question at the topic's end is the one closest to it
  const struggles = useRef(new Map<number, string[]>());
  const struggleSlide = useRef(-1);   // the slide they last struggled on (a classmate's moment there helps)
  /** here: a classmate may help right after this box (classmateMid); false: at the topic's end (after "another way to see it") */
  const noteStruggle = useCallback((what?: string, here = true) => {
    const i = playerRef.current.slideIndex;
    if (here) struggleSlide.current = i;
    const text = (what ?? deck.slides[i]?.elements.map(shownWords).join(' ') ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
    if (!text) return;
    const topic = topicOf[i] ?? 0;
    const list = struggles.current.get(topic) ?? [];
    if (!list.includes(text)) struggles.current.set(topic, [...list, text].slice(-6));
  }, [deck, topicOf, playerRef]);
  const { track: trackEvent } = tracking;   // (stable)
  const liveLevel = useRef<ConfusionLevel>('clear');
  // What reacts to a box's level right away (the professor's check-in: useCheckIns sets it)
  const onMeter = useRef<(signal: ConfusionSignal, where: Where) => void>(() => {});
  /** The level right now changed (a box got confusing, or faded): logged, for "minutes spent confused" */
  const checkLive = useCallback(() => {
    const i = playerRef.current.slideIndex;
    if (i < 0 || i >= deck.slides.length) return;
    const topic = topicOf[i] ?? 0;
    const level = meter.current.live(topic);
    if (level === liveLevel.current) return;
    const from = liveLevel.current;
    liveLevel.current = level;
    const hot = meter.current.hotPoint(topic);
    trackEvent('confusion_level', { level, from, topicScore: meter.current.topic(topic).score, box: hot?.box || null, now: hot?.now ?? 0, overall: meter.current.overall().score });
    // (trackEvent, not tracking: that's a new object every render, which restarted the 5 s check below before it ever ran)
  }, [deck, topicOf, trackEvent, meter, playerRef]);
  /**
   * An action into the meter: at the box being said now (or `box`; null: the slide itself), on this slide
   * (or `slide`). `same`: what makes two of them the same action (a hands-on item), else one per 10 s.
   */
  const feel = useCallback((signal: ConfusionSignal, at: { box?: string | null; slide?: number; same?: string } = {}) => {
    const p = playerRef.current;
    const slide = at.slide ?? p.slideIndex;
    if (!started || slide < 0 || slide >= deck.slides.length) return;
    const box = 'box' in at ? at.box ?? null : p.activeId && !isIntroId(p.activeId) ? p.activeId : null;
    const where = { topic: topicOf[slide] ?? 0, slide, box };
    if (!meter.current.record(signal, where, Date.now(), at.same).counted) return;
    checkLive();
    onMeter.current(signal, where);
  }, [started, deck, topicOf, checkLive, meter, playerRef]);
  // (a confusing moment fades: the level is checked now and then too)
  useEffect(() => {
    if (!started) return;
    const t = setInterval(checkLive, 5000);
    return () => clearInterval(t);
  }, [started, checkLive]);
  // A topic is left (on to another, or the lesson's end): it joins the overall level, and its snapshot is logged
  // (left before its end, the tab hidden: a snapshot marked partial; the latest per topic is the one that counts)
  const topicLeft = useRef<number | null>(null);   // the topic being taught now
  const lastPartial = useRef('');   // (a partial snapshot again with nothing new: not sent)
  const topicSnapshot = useCallback((topic: number, partial: boolean) => {
    const r = partial ? meter.current.topic(topic) : meter.current.endTopic(topic);
    const o = meter.current.overall();
    const slideId = (i: number) => deck.slides[i]?.id;
    const value = {
      lesson: deck.lessonId, topic, name: deck.slides[topicOf.indexOf(topic)]?.topic?.trim().slice(0, 80) ?? '', partial,
      score: r.score, beforeCheck: r.beforeCheck, level: r.level, overall: o.score, overallLevel: o.level,
      hardest: r.hardest ? { slide: slideId(r.hardest.slide) ?? null, box: r.hardest.box || null, total: r.hardest.total } : null,
      signals: r.signals, points: snapshotPoints(meter.current.pointsOf(topic), slideId),
    };
    // the server drops an event over 4000 characters: fewer boxes until it fits (the most points first)
    while (JSON.stringify(value).length > 3500 && value.points.length) value.points = value.points.slice(0, -1);
    const key = JSON.stringify(value);
    if (partial && key === lastPartial.current) return;
    lastPartial.current = partial ? key : '';
    signals.track('confusion_topic', { section: topic, value });
  }, [deck, topicOf, meter]);
  useEffect(() => {
    if (!started) return;
    const topic = player.status === 'finished' ? null : topicOf[player.slideIndex] ?? 0;
    if (topicLeft.current !== null && topicLeft.current !== topic) topicSnapshot(topicLeft.current, false);
    topicLeft.current = topic;
  }, [started, player.slideIndex, player.status, topicOf, topicSnapshot]);
  useEffect(() => {
    if (!started) return;
    const onHide = () => { if (document.visibilityState === 'hidden' && topicLeft.current !== null) topicSnapshot(topicLeft.current, true); };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, [started, topicSnapshot]);
  /** What the confusion meter knows, for the professor's answers (nothing when it's all going fine) */
  const meterForTutor = useCallback((slide: number) => {
    const topic = topicOf[slide] ?? 0;
    const t = meter.current.topic(topic);
    const o = meter.current.overall();
    if (t.level === 'clear' && o.level !== 'confused') return '';
    const h = t.hardest;
    const el = h?.box ? deck.slides[h.slide]?.elements.find((e) => e.id === h.box) : null;
    const words = el ? shownWords(el).replace(/\s+/g, ' ').trim().slice(0, 140) : '';
    return ` From what the learner has done, this part seems ${t.level === 'confused' ? 'confusing' : t.level === 'unsure' ? 'a bit unclear' : 'fine'} to them` +
      `${o.level === 'confused' ? ', and the lesson has been hard for them so far' : ''}${words ? ` (the hardest bit: "${words}")` : ''}.` +
      ' Keep the answer plain and concrete, one idea at a time.';
  }, [deck, topicOf, meter]);
  /** The levels behind a reaction (logged with it: every classmate move traces back to what caused it) */
  const meterNow = useCallback((topic: number) => ({ topicLevel: meter.current.topic(topic).level, overallLevel: meter.current.overall().level }), [meter]);

  return { struggles, struggleSlide, noteStruggle, liveLevel, onMeter, feel, topicLeft, lastPartial, meterForTutor, meterNow };
}
export type Confusion = ReturnType<typeof useConfusion>;
