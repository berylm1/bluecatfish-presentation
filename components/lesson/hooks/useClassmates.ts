'use client';

import { useEffect, useRef, useCallback } from 'react';
import { shownWords, speakingOrder, spokenText } from '@/lib/canvas/queue';
import type { BankQuestion } from '@/lib/canvas/types';
import { learnerHeaders } from '@/lib/learnerSession';
import type { ClassmateId } from '@/lib/classmates';
import { conceptMap, builtOn } from '@/lib/canvas/concepts';
import { isIntroId } from '@/lib/canvas/intro';
import {
  CURIOUS_CHANCE, CONFUSED_CURIOUS, MIX_UP_EVERY_CLEAR, MIX_UP_EVERY, MID_AFTER_ASK_MS, MID_ON_SCREEN_MIN, LIVE_CLASSMATES,
} from '@/lib/settings';
import { atLeast } from '@/lib/confusion';
import { classmateBudget } from '@/lib/lesson/playing';
import type { FinnLine } from '@/lib/lesson/types';
import { ON_SCREEN_BANK_MIN, MID_HELP_COOLDOWN_MS, MID_COOLDOWN_MS, MID_CHANCE, MID_RELATED_MIN } from '@/lib/lesson/timings';
import type { Lesson } from '@/components/lesson/hooks/useLessonSetup';
import type { Memory } from '@/components/lesson/hooks/useLessonMemory';
import type { Screen } from '@/components/lesson/hooks/useLessonSettings';
import type { Playback } from '@/components/lesson/hooks/usePlayback';
import type { Confusion } from '@/components/lesson/hooks/useConfusion';
import type { ChatLog } from '@/components/lesson/hooks/useChatLog';
import type { Speaking } from '@/components/lesson/hooks/useSpeaking';
import type { QuestionBank } from '@/components/lesson/hooks/useQuestionBank';

/*
 * A classmate's turn at a topic's end, on top of the rhythm in classmateBudget (lib/lesson/playing.ts) (classmateTurn, classmateLine):
 *   - the learner asked nothing in the topic and the bank has a question on it nobody asked: a classmate asks it
 *     (a good question they didn't think of, or didn't dare ask)
 *   - they asked: their question's follow-ups were the classmates' part; now and then one is still just curious
 *   - what's asked helps most where the learner is: if they struggled in the topic (mistakes in a hands-on box,
 *     "simpler please", "I'm lost", a puzzled face) the open question closest to what they struggled with, a
 *     checking or curious one first, and never a mix-up; if it went well, now and then Finn's mix-up to catch
 *     (a challenge), else a question from whoever has spoken least
 */

/**
 * Maya, Finn and Leo: when one of them speaks up (at a topic's end, or in the middle of one), who, and what they ask.
 * How often follows how much the learner asks and how the lesson is going for them.
 */
export function useClassmates({ lesson, now, screen, play, conf, chatLog, speech, bank }: { lesson: Lesson; now: Memory; screen: Screen; play: Playback; conf: Confusion; chatLog: ChatLog; speech: Speaking; bank: QuestionBank }) {
  const { started, topicOf, deck, slideText, onScreen } = lesson;
  const {
    topicsSeen, meter, midTopics, learnerQuestions, classmateWho, lastMixUp, midRef, detourBusy, finnBusy, yourTurnRef, mateTalkAt, learnerAskedAt,
    midResume, classmateTopics,
  } = now;
  const { classmateOn, classmateOnRef } = screen;
  const { player, tracking, playerRef, variantNow, selfCheckRef, cuesRef } = play;
  const { struggles, meterNow } = conf;
  const { tutorBusyRef } = chatLog;
  const { mateSays } = speech;
  const { openQuestions, closestTo, scoredAgainst, prepLine, homeSlide, bankAsked, lineFor, runDetour, endDetour } = bank;
  useEffect(() => { if (started) topicsSeen.current.add(topicOf[player.slideIndex] ?? 0); }, [started, player.slideIndex, topicOf, topicsSeen]);
  const endsSinceTurn = useRef(0);
  const endsCounted = useRef(new Set<number>());
  const curious = useRef(new Map<number, boolean>());   // topic → is a classmate curious there anyway (rolled once)
  const topicName = useCallback((topic: number) => deck.slides[topicOf.indexOf(topic)]?.topic?.trim() ?? '', [deck, topicOf]);
  /**
   * Did the learner struggle in the topic? The confusion meter's topic level (lib/confusion.ts): "I'm lost", "simpler
   * please", "again", hands-on mistakes and hints, "another way to see it", a puzzled face, Finn's mix-up believed…
   * at least unsure. Or the topic before ended unsure or worse: go gently here too.
   * (was: any one of those, counted apart: struggledOld)
   */
  const struggled = useCallback((topic: number) => {
    const m = meter.current;
    return atLeast(m.topic(topic).level, 'unsure') || (topic > 0 && m.hasEnded(topic - 1) && atLeast(m.topic(topic - 1).level, 'unsure'));
  }, [meter]);
  // const struggledOld = (topic: number) => {
  //   const st = tracking.stateOf(topic);
  //   return st.confusion_marks + st.simplify_requests + st.repeats > 0 || (struggles.current.get(topic)?.length ?? 0) >= 2
  //     || shaky.current.has(topic - 1) || helperUsed.current.has(topic);
  // };
  /** What was hardest in the topic, in words: its hardest box (the meter's), then what they struggled with; else `fallback` */
  const troubleText = useCallback((topic: number, fallback: string) => {
    const h = meter.current.topic(topic).hardest;
    const el = h?.box ? deck.slides[h.slide]?.elements.find((e) => e.id === h.box) : null;
    return [el ? shownWords(el) : '', ...(struggles.current.get(topic) ?? [])].map((t) => t.replace(/\s+/g, ' ').trim()).filter(Boolean).join('; ').slice(0, 300) || fallback;
  }, [deck, meter, struggles]);
  /**
   * Does a classmate speak at this topic's end, and why (null: not this time). The rhythm is the learner's asking
   * (classmateBudget); a topic where they asked nothing gets the question they didn't ask, when the bank has one.
   */
  const classmateTurn = useCallback((topic: number): { why: 'quiet' | 'due' | 'curious' | 'help'; struggling: boolean } | null => {
    // (a classmate already spoke mid-topic: like the learner asking, that was the classmates' part)
    const asked = tracking.stateOf(topic).questions > 0 || midTopics.current.has(topic);
    const open = openQuestions(topicName(topic)).length > 0;
    const b = classmateBudget(learnerQuestions.current, topicsSeen.current.size);
    const struggling = struggled(topic);
    const overall = meter.current.overall().level;
    if (!curious.current.has(topic)) curious.current.set(topic, Math.random() < CURIOUS_CHANCE * (overall === 'confused' ? CONFUSED_CURIOUS : 1));
    if (!asked && open) return { why: 'quiet', struggling };
    if (!asked && endsSinceTurn.current + 1 >= b.every) return { why: 'due', struggling };
    // A confused topic: a classmate's question that clears it up, even when the learner asked (not after a mid-topic moment)
    if (open && meter.current.topic(topic).level === 'confused' && !midTopics.current.has(topic)) return { why: 'help', struggling: true };
    // (they asked here: the follow-ups after their question were the classmates' part; a learner who asks a lot gets no extra)
    return open && curious.current.get(topic) && (!asked || b.every === 1) ? { why: 'curious', struggling } : null;
  }, [tracking, openQuestions, topicName, struggled, learnerQuestions, meter, midTopics, topicsSeen]);
  /** Who has spoken least so far (Finn last on a tie: he has his mix-ups and the hands-on boxes) */
  const leastSpoken = useCallback((): ClassmateId[] => {
    const n = (id: ClassmateId) => classmateWho.current.filter((w) => w === id).length;
    return (['maya', 'leo', 'finn'] as ClassmateId[]).sort((a, b) => n(a) - n(b));
  }, [classmateWho]);
  /** What the classmate says: the question that helps most where the learner is (see classmateTurn above) */
  const classmateLine = useCallback(async (topic: number, plan: { why: string; struggling: boolean }): Promise<FinnLine | null> => {
    const name = topicName(topic);
    const slides = deck.slides.map((_, i) => i).filter((i) => topicOf[i] === topic);
    const taught = slides.map(slideText).join(' | ');
    const open = openQuestions(name);
    const fromBank = (q: BankQuestion): FinnLine => ({ question: q.q, who: q.asker, bank: q });
    // Struggled here: the open question closest to what they struggled with, a checking (Finn) or curious (Maya) one first: it clears it up
    if (plan.struggling && open.length) {
      const ranked = await closestTo(troubleText(topic, taught), open);
      return fromBank(ranked.find((q) => q.asker !== 'leo') ?? ranked[0]);
    }
    // Went well: now and then Finn's mix-up to catch (a challenge; never when it would confuse, nor right after Finn spoke).
    // The meter overall: confused, none; clear, more often
    const turn = classmateWho.current.length;
    const overall = meter.current.overall();
    const every = overall.level === 'clear' && overall.topics > 0 ? MIX_UP_EVERY_CLEAR : MIX_UP_EVERY;
    if (!plan.struggling && overall.level !== 'confused' && plan.why !== 'curious' && turn - lastMixUp.current >= every && classmateWho.current[turn - 1] !== 'finn') {
      // (with a concept map: he mixes up two linked ideas of this topic, both already taught)
      const map = conceptMap(deck);
      const ids = new Set(slides.map((i) => deck.slides[i].id));
      const pair = map ? [...map.ideas].reverse().flatMap((c) => (ids.has(c.slide) ? c.needs.map((n) => [map.ideas.find((x) => x.id === n), c] as const) : [])).find(([a]) => !!a) : null;
      const mix = await fetchClassmate(name, taught, true, 'finn', pair ? [`${pair[0]!.name}: ${pair[0]!.means}`, `${pair[1].name}: ${pair[1].means}`] : undefined);
      if (mix) return mix;
    }
    // A question: a curious moment is Maya's kind; otherwise whoever has spoken least asks one of theirs
    if (open.length) {
      const order = plan.why === 'curious' ? (['maya', 'leo', 'finn'] as ClassmateId[]) : leastSpoken();
      // (the lesson on its own, CLASSMATES_ON_SCREEN: from the two open questions closest to the slide on the screen, so it
      // fits what they're looking at; was: any of the topic's, by who had spoken least)
      if (!onScreen) return fromBank(order.map((w) => open.find((q) => q.asker === w)).find(Boolean) ?? open[0]);
      // None of them close to it (the bank was written for the topic, not its slides): one written now about the slide on
      // the screen, checked on the server like any classmate line (the professor answers it live); not ready: the closest
      const now = slideText(playerRef.current.slideIndex);
      const ranked = await scoredAgainst(now, open);
      const close = ranked.filter((x) => x.score >= ON_SCREEN_BANK_MIN).slice(0, 2).map((x) => x.q);
      if (close.length) return fromBank(order.map((w) => close.find((q) => q.asker === w)).find(Boolean) ?? close[0]);
      const live = await fetchClassmate(name, now, false, order[0]);
      if (live) return live;
      return fromBank(ranked[0]?.q ?? open[0]);
    }
    // None left in the bank: one written now (a question, not a mix-up)
    return fetchClassmate(name, taught, false, leastSpoken()[0]);
    // (fetchClassmate is further down: only called later)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deck, topicOf, slideText, openQuestions, closestTo, topicName, leastSpoken, troubleText, onScreen, scoredAgainst]);
  // Boxes ("slide:box") help was already offered for because of the meter (the professor's check-in, a classmate's question)
  const helped = useRef(new Set<string>());
  const midMatch = useRef(new Map<number, { q: BankQuestion; score: number } | null>());   // slide → the open question closest to it
  const midPending = useRef<{ why: 'struggle' | 'curious'; from: number; q?: BankQuestion } | null>(null);
  // Each slide, as it starts: the topic's open question closest to it (for a curious moment there)
  useEffect(() => {
    const i = player.slideIndex;
    if (!started || !classmateOn || midMatch.current.has(i) || !deck.slides[i]) return;
    const open = openQuestions(topicName(topicOf[i] ?? 0));
    midMatch.current.set(i, null);
    if (!open.length) return;
    // (the lesson on its own, CLASSMATES_ON_SCREEN: a question written for this slide is its moment; else the one closest
    // to the slide's last box, the one it's asked after, and its pictures. Was: the whole slide's words)
    let about = slideText(i);
    if (onScreen) {
      const mine = open.find((q) => q.anchor === deck.slides[i].id);
      if (mine) { midMatch.current.set(i, { q: mine, score: 1 }); void prepLine(mine); return; }
      const parts = speakingOrder(deck.slides[i]);
      const last = parts[parts.length - 1];
      const pics = deck.slides[i].elements.filter((e) => e.type === 'image').map(shownWords).filter(Boolean);
      const box = last ? [shownWords(last), last.silent ? '' : spokenText(last)].filter(Boolean).join(' ') : '';
      if (box || pics.length) about = [box, ...pics.map((p) => `[picture: ${p}]`)].join(' | ');
    }
    fetch('/api/bank/match', {
      method: 'POST', headers: learnerHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ question: about.slice(0, 300), items: open.map((q) => ({ id: q.id, q: q.q })) }), signal: AbortSignal.timeout(5000),
    }).then((res) => (res.ok ? res.json() : null)).then((d) => {
      const top = d?.scores?.[0];
      const q = top && open.find((x) => x.id === top.id);
      if (q) { midMatch.current.set(i, { q, score: top.score }); if (homeSlide.get(q.id) === i) void prepLine(q); }
    }).catch(() => { /* no curious moment on this slide */ });
  }, [started, classmateOn, player.slideIndex, deck, topicOf, openQuestions, topicName, slideText]);
  midRef.current = {
    /** Does a classmate speak up after this box's sentence? (when, and how often: MID_COOLDOWN_MS in lib/lesson/timings.ts) */
    due: (el) => {
      if (!started || !classmateOnRef.current || el.type === 'activity' || isIntroId(el.id)) return false;
      if (detourBusy.current || variantNow.current || finnBusy.current || tutorBusyRef.current || yourTurnRef.current || selfCheckRef.current) return false;
      const i = playerRef.current.slideIndex;
      const topic = topicOf[i] ?? 0;
      const lastOfTopic = i + 1 >= deck.slides.length || topicOf[i + 1] !== topic;
      if (lastOfTopic || midTopics.current.has(topic)) return false;
      // only once the slide has been said to its end: never between two of its parts, or before its hands-on box
      // (was: after any part, so the question cut into the explanation)
      const parts = deck.slides[i] ? speakingOrder(deck.slides[i]) : [];
      if (parts[parts.length - 1]?.id !== el.id) return false;
      const since = Date.now() - mateTalkAt.current;
      if (since < MID_HELP_COOLDOWN_MS) return false;
      // (the lesson on its own: the learner asked a little while ago: their question and its follow-ups were the class's
      // part; nothing unprompted on top, CLASSMATES_ON_SCREEN)
      if (onScreen && Date.now() - learnerAskedAt.current < MID_AFTER_ASK_MS) return false;
      // Unclear on this slide right now (the meter's box "now" score, unsure or worse, not a camera guess alone): the
      // topic's open question closest to it. Not for "I'm lost" alone: "another way to see it" was its help (its
      // question comes at the topic's end). (was: any struggle on this slide, struggleSlide)
      const hot = meter.current.hotPoint(topic, Date.now(), i);
      // (also: help was already offered for this box, by the professor's check-in or a classmate: "No thanks" means no)
      const handled = hot && (helped.current.has(`${hot.slide}:${hot.box}`) || Object.keys(hot.signals).every((k) => k === 'lost' || k.startsWith('helper_') || k === 'puzzled'));
      if (hot && hot.sure && atLeast(hot.level, 'unsure') && !handled && openQuestions(topicName(topic)).length) {
        helped.current.add(`${hot.slide}:${hot.box}`);
        midPending.current = { why: 'struggle', from: topic };
        return true;
      }
      if (since < MID_COOLDOWN_MS) return false;
      const m = midMatch.current.get(i);
      const every = classmateBudget(learnerQuestions.current, topicsSeen.current.size).every;
      const chance = (MID_CHANCE[every] ?? 0.1) * (meter.current.overall().level === 'confused' ? CONFUSED_CURIOUS : 1);
      // (the lesson on its own: closer to the box and picture; a question written for this slide, twice as often)
      const close = onScreen ? MID_ON_SCREEN_MIN : MID_RELATED_MIN;
      const odds = onScreen && m?.q.anchor === deck.slides[i]?.id ? Math.min(0.5, chance * 2) : chance;
      if (m && !bankAsked.current.has(m.q.id) && homeSlide.get(m.q.id) === i && m.score >= close && Math.random() < odds) {
        midPending.current = { why: 'curious', from: topic, q: m.q };
        return true;
      }
      return false;
    },
    run: async () => {
      const mid = midPending.current;
      midPending.current = null;
      const at = playerRef.current.slideIndex;
      const go = () => { if (playerRef.current.slideIndex === at) playerRef.current.nextClip(); };
      if (!mid) { go(); return; }
      midTopics.current.add(topicOf[at] ?? 0);
      let q = mid.q ?? null;
      if (!q) {
        // the open question closest to what they struggled with: a checking (Finn) or curious (Maya) one first, it clears it up
        const hot = meter.current.hotPoint(mid.from, Date.now(), at);
        const el = hot?.box ? deck.slides[at]?.elements.find((e) => e.id === hot.box) : null;
        // (with a concept map: a question about an idea of the slide they're stuck on, or one it builds on, first)
        const open = openQuestions(topicName(mid.from));
        const map = conceptMap(deck);
        const hotIdeas = map && hot ? map.ideas.filter((c) => c.slide === deck.slides[hot.slide]?.id) : [];
        const near = map ? new Set(hotIdeas.flatMap((c) => [c.id, ...builtOn(map, c.id).map((n) => n.id)])) : new Set<string>();
        const about = map ? open.filter((x) => near.has(map.questions[x.id])) : [];
        const ranked = await closestTo((el && shownWords(el)) || struggles.current.get(mid.from)?.join('; ') || slideText(at), about.length ? about : open);
        q = ranked.find((x) => x.asker !== 'leo') ?? ranked[0] ?? null;
      }
      if (!q || bankAsked.current.has(q.id) || playerRef.current.slideIndex !== at) { go(); return; }
      mateTalkAt.current = Date.now();
      classmateWho.current.push(q.asker);
      tracking.track('tutor_decision', { action: 'classmate_mid', why: mid.why, question: q.q.slice(0, 300), who: q.asker, byMeter: mid.why === 'struggle', ...meterNow(mid.from) }, { classmate_turns: 1 });
      midResume.current = true;
      const said = await mateSays(q.asker, await lineFor(q), true);
      if (!said || playerRef.current.slideIndex !== at) {
        // cut off (the learner spoke, asked, or moved): what they did decides; nothing taking over: on with the lesson
        midResume.current = false;
        setTimeout(() => { if (!detourBusy.current && !tutorBusyRef.current && !variantNow.current && playerRef.current.status === 'paused') go(); }, 400);
        return;
      }
      // its answer slide (cut short: "Back to the lesson" goes on to the next box, a question or a command decides)
      if (!(await runDetour([{ q, ask: false }]))) return;
      midResume.current = false;
      await endDetour();
      go();
    },
  };
  const classmateAsked = useRef<string[]>([]);
  // Finn remembers (FINN_REMEMBERS): the first mix-up the learner caught, and his line owning up to it (said once, at his next turn)
  const ownUp = useRef<{ topic: number; line: Promise<string | null>; used: boolean } | null>(null);
  // The classmate's line for a topic, fetched (and voiced) while its last slide plays, so they speak at once
  const finnReady = useRef(new Map<number, { struggling: boolean; line: Promise<FinnLine | null> }>());
  const finnLine = useCallback((topic: number, plan: { why: string; struggling: boolean }): Promise<FinnLine | null> => {
    // (picked again when the learner started struggling since: what helps them is different now)
    if (finnReady.current.get(topic)?.struggling !== plan.struggling) {
      finnReady.current.set(topic, { struggling: plan.struggling, line: classmateLine(topic, plan)
        .then(async (line) => {
          // a bank question: said the asker's own way (the same question: its answer slide still answers it)
          if (line?.bank) { const q = line.bank; line = { ...line, question: await Promise.race([prepLine(q), new Promise<string>((r) => setTimeout(() => r(q.q), 5000))]) }; }
          if (line) cuesRef.current.preload(line.question, line.who);
          return line;
        }) });
    }
    return finnReady.current.get(topic)!.line;
  }, [classmateLine, cuesRef]);
  useEffect(() => {
    const i = player.slideIndex;
    const lastOfTopic = i + 1 >= deck.slides.length || topicOf[i + 1] !== topicOf[i];
    if (!started || !classmateOn || !lastOfTopic || classmateTopics.current.has(topicOf[i])) return;
    const plan = classmateTurn(topicOf[i]);
    if (plan) finnLine(topicOf[i], plan);
  }, [started, classmateOn, player.slideIndex, deck, topicOf, classmateTurn, finnLine, classmateTopics]);

  /** Finn's line about what was just taught (a question, or a mistake to catch), or null (none, too slow, or rate-limited). */
  const fetchClassmate = useCallback(async (topic: string, taught: string, mistake: boolean, who: ClassmateId, mix?: string[]): Promise<FinnLine | null> => {
    if (mistake) who = 'finn';   // (only Finn makes mix-ups)
    try {
      const res = await fetch('/api/classmate', {
        method: 'POST',
        headers: learnerHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ topic, slideText: taught.slice(0, 2000), asked: classmateAsked.current, mistake, who, ...(mistake && mix && LIVE_CLASSMATES ? { mix } : {}) }),
        signal: AbortSignal.timeout(10000),
      });
      const d = res.ok ? await res.json() : null;
      return d?.question ? { question: d.question, truth: d.truth || undefined, who } : null;
    } catch {
      return null;
    }
  }, []);

  return {
    endsSinceTurn, endsCounted, curious, topicName, struggled, troubleText, classmateTurn, helped, midMatch, midPending, classmateAsked, ownUp,
    finnReady, finnLine,
  };
}
export type Classmates = ReturnType<typeof useClassmates>;
