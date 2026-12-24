'use client';

import { useMemo, useRef, useCallback, useEffect } from 'react';
import { spokenText, shownWords, speakingOrder } from '@/lib/canvas/queue';
import type { BankQuestion } from '@/lib/canvas/types';
import { learnerHeaders } from '@/lib/learnerSession';
import { conceptMap, questionSlides } from '@/lib/canvas/concepts';
import { currentAudio } from '@/lib/canvas/aiFields';
import { answerGist, TOGETHER_ID, setAreaText } from '@/lib/canvas/together';
import { LIVE_CLASSMATES, SAID_FRESH_MS, LIVE_WORDS_WAIT_MS, FOLLOW_UP_SAME_MIN, SHORT_ANSWERS } from '@/lib/settings';
import { BANK_FOLLOW_UPS, BANK_ANSWER_MIN, BANK_RELATED_MIN, MORPH_BACK_MS } from '@/lib/lesson/timings';
import { shortAnswer } from '@/lib/lesson/playing';
import type { Lesson } from '@/components/lesson/hooks/useLessonSetup';
import type { Memory } from '@/components/lesson/hooks/useLessonMemory';
import type { Playback } from '@/components/lesson/hooks/usePlayback';
import type { Speaking } from '@/components/lesson/hooks/useSpeaking';
import type { Answers } from '@/components/lesson/hooks/useAnswers';

/**
 * The lesson's question bank (reviewed questions with answer slides): finding the one closest to what was asked, what
 * a classmate could ask next, and playing the answer slides.
 */
export function useQuestionBank({ lesson, now, play, speech, answers }: { lesson: Lesson; now: Memory; play: Playback; speech: Speaking; answers: Answers }) {
  const { deck, onScreen } = lesson;
  const { detourBusy, setClassmateSaying } = now;
  const { playerRef, cuesRef, tracking, cues, setVariant, tutor } = play;
  const { headsUp } = speech;
  const { helperSeq, variantMode, variantAfter, detourAt, setHelperActive } = answers;
  // Questions with an answer slide that says something
  const bankList = useMemo(() => (deck.bank && !deck.bank.off ? deck.bank.questions : [])
    .filter((q) => q.slide.elements.some((e) => !e.silent && spokenText(e))), [deck]);
  const bankAsked = useRef(new Set<string>());   // asked this lesson (by anyone): not asked again by a classmate
  // Each question's own slide: the one of its topic whose words are closest to it and its answer. A classmate only
  // asks what the lesson has got to (was: any question of the topic, or a related one from a topic still to come,
  // so a question could come up on a slide that had nothing to do with it)
  // With a concept map (lib/canvas/concepts.ts): a question's slide is its idea's slide, as a person checked it in the
  // editor. Questions with no idea (and lessons with no map) are matched by their words, as before.
  const homeSlide = useMemo(() => {
    const map = conceptMap(deck);
    const tagged = map ? questionSlides(deck, map) : new Map<string, number>();
    const words = (t: string) => new Set(t.toLowerCase().match(/[a-z]{4,}/g) ?? []);
    const slides = deck.slides.map((sl) => words(sl.elements.map((e) => `${shownWords(e)} ${e.silent ? '' : spokenText(e)}`).join(' ')));
    const home = new Map<string, number>();
    for (const q of bankList) {
      const known = tagged.get(q.id);
      if (known !== undefined) { home.set(q.id, known); continue; }
      // (the lesson on its own: the slide it was written for, CLASSMATES_ON_SCREEN)
      const anchored = onScreen && q.anchor ? deck.slides.findIndex((sl) => sl.id === q.anchor && sl.topic?.trim() === q.topic) : -1;
      if (anchored >= 0) { home.set(q.id, anchored); continue; }
      const mine = words(`${q.q} ${q.slide.elements.map((e) => `${shownWords(e)} ${spokenText(e)}`).join(' ')}`);
      let best = -1, at = -1;
      deck.slides.forEach((sl, i) => {
        if (sl.topic?.trim() !== q.topic) return;
        let n = 0;
        for (const w of mine) if (slides[i].has(w)) n++;
        if (n > best) { best = n; at = i; }   // (a tie: the earlier slide)
      });
      if (at >= 0) home.set(q.id, at);
    }
    return home;
  }, [deck, bankList, onScreen]);
  /** The lesson has got to this question's slide (its topic isn't in the lesson: never) */
  const taught = useCallback((q: BankQuestion) => (homeSlide.get(q.id) ?? Infinity) <= playerRef.current.slideIndex, [homeSlide, playerRef]);
  // A classmate's question in their own words (the hybrid classmates, LIVE_CLASSMATES): asked for as soon as the
  // question is a candidate, so it's ready (and voiced) by their turn; not ready or not approved: as written
  const liveWords = useRef(new Map<string, Promise<string>>());
  const lastSaid = useRef<{ text: string; at: number } | null>(null);   // the learner's last question (tied in, if related)
  const prepLine = useCallback((q: BankQuestion): Promise<string> => {
    if (!LIVE_CLASSMATES) return Promise.resolve(q.q);
    let p = liveWords.current.get(q.id);
    if (!p) {
      const said = lastSaid.current && Date.now() - lastSaid.current.at < SAID_FRESH_MS ? lastSaid.current.text : '';
      p = fetch('/api/classmate', {
        method: 'POST', headers: learnerHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ reword: { who: q.asker, question: q.q, said } }), signal: AbortSignal.timeout(9000),
      }).then((res) => (res.ok ? res.json() : null)).then((d) => {
        const line = typeof d?.line === 'string' && d.line.trim() ? d.line.trim() : null;
        if (line) cuesRef.current.preload(line, q.asker);
        return line ?? q.q;
      }).catch(() => q.q);
      liveWords.current.set(q.id, p);
    }
    return p;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const lineFor = useCallback(async (q: BankQuestion) => {
    const line = await Promise.race([prepLine(q), new Promise<string>((r) => setTimeout(() => r(q.q), LIVE_WORDS_WAIT_MS))]);
    // (logged as it's said: what each person heard can be reported; used: false = said as written)
    if (LIVE_CLASSMATES) tracking.track('tutor_decision', { action: 'classmate_live', kind: 'reword', who: q.asker, used: line !== q.q, line: line.slice(0, 220), from: q.q.slice(0, 160) });
    return line;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prepLine]);
  /** The bank question closest to the learner's (close enough to answer it), and related ones for the classmates to ask */
  const matchBank = useCallback(async (question: string, followUps = BANK_FOLLOW_UPS): Promise<{ best: BankQuestion | null; related: BankQuestion[] }> => {
    const none = { best: null, related: [] };
    if (!bankList.length) return none;
    try {
      const res = await fetch('/api/bank/match', {
        method: 'POST', headers: learnerHeaders({ 'Content-Type': 'application/json' }),
        // (confirm: the closest one is checked to ask the same thing before its answer is played: was closeness alone,
        // and "How do blue catfish find food in muddy water?" got "Do blue catfish taste muddy?"'s answer)
        body: JSON.stringify({ question, items: bankList.map((q) => ({ id: q.id, q: q.q })), confirm: BANK_ANSWER_MIN }), signal: AbortSignal.timeout(9000),
      });
      const data = res.ok ? await res.json() : {};
      const scores: { id: string; score: number }[] = data.scores ?? [];
      const byId = new Map(bankList.map((q) => [q.id, q]));
      const notSame = data.confirmed?.same === false && data.confirmed.id === scores[0]?.id;
      if (notSame) tracking.track('tutor_decision', { action: 'bank_match_rejected', q: (byId.get(scores[0].id)?.q ?? '').slice(0, 120) });
      const top = scores[0] && scores[0].score >= BANK_ANSWER_MIN && !notSame ? byId.get(scores[0].id) ?? null : null;
      // related: not the answer, not asked yet, one per classmate (in closeness order), up to followUps
      const related: BankQuestion[] = [];
      const askers = new Set<string>();
      for (const sc of scores) {
        const q = byId.get(sc.id);
        if (!q || q === top || sc.score < BANK_RELATED_MIN || bankAsked.current.has(q.id) || askers.has(q.asker) || !taught(q)) continue;
        // (the lesson on its own: only a follow-up on the same thing, and on the slide's topic: was any related one,
        // CLASSMATES_ON_SCREEN)
        if (onScreen && (sc.score < FOLLOW_UP_SAME_MIN || q.topic !== deck.slides[playerRef.current.slideIndex]?.topic?.trim())) continue;
        if (top && sc.score >= BANK_ANSWER_MIN) continue;   // (the same question in other words: its answer is the one they're getting)
        related.push(q);
        askers.add(q.asker);
        if (related.length >= followUps) break;
      }
      return { best: top, related };
    } catch {
      return none;
    }
  }, [bankList, taught, tracking, onScreen, deck, playerRef]);
  /** The topic's bank questions nobody has asked yet */
  const openQuestions = useCallback((topicName: string): BankQuestion[] =>
    bankList.filter((q) => q.topic === topicName && !bankAsked.current.has(q.id) && taught(q)), [bankList, taught]);
  /** (CLASSMATES_ON_SCREEN) The questions with their closeness (0-1) to `about`, closest first; the lookup fails: none */
  const scoredAgainst = useCallback(async (about: string, items: BankQuestion[]): Promise<{ q: BankQuestion; score: number }[]> => {
    try {
      const res = await fetch('/api/bank/match', {
        method: 'POST', headers: learnerHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ question: about.slice(0, 300), items: items.map((q) => ({ id: q.id, q: q.q })) }), signal: AbortSignal.timeout(4000),
      });
      const scores: { id: string; score: number }[] = res.ok ? (await res.json()).scores ?? [] : [];
      const byId = new Map(items.map((q) => [q.id, q]));
      return scores.flatMap((sc) => (byId.has(sc.id) && typeof sc.score === 'number' ? [{ q: byId.get(sc.id)!, score: sc.score }] : []));
    } catch {
      return [];
    }
  }, []);
  /** Questions in order of closeness to `about` (what the learner struggled with); as they are when the lookup fails */
  const closestTo = useCallback(async (about: string, items: BankQuestion[]): Promise<BankQuestion[]> => {
    if (items.length < 2) return items;
    try {
      const res = await fetch('/api/bank/match', {
        method: 'POST', headers: learnerHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ question: about.slice(0, 300), items: items.map((q) => ({ id: q.id, q: q.q })) }), signal: AbortSignal.timeout(4000),
      });
      const scores: { id: string }[] = res.ok ? (await res.json()).scores ?? [] : [];
      const rank = new Map(scores.map((sc, n) => [sc.id, n]));
      return [...items].sort((a, b) => (rank.get(a.id) ?? 99) - (rank.get(b.id) ?? 99));
    } catch {
      return items;
    }
  }, []);
  /**
   * Answer slides, one after another: a classmate asks (when it's theirs), then the slide turns into the
   * answer and the professor says it, box by box. Resolves true when all were said; false when cut short
   * ("Back to the lesson", a question, a command). The caller ends it (endDetour) and says what's next.
   */
  const runDetour = useCallback(async (steps: { q: BankQuestion; ask: boolean }[], short = false): Promise<boolean> => {
    detourBusy.current = true;
    try { return await detourSteps(steps, short); } finally { detourBusy.current = false; }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cues, tracking]);
  /** short: the learner's own question (SHORT_ANSWERS: its short version, "Tell me more" for the rest) */
  const detourSteps = async (steps: { q: BankQuestion; ask: boolean }[], short = false): Promise<boolean> => {
    const seq = ++helperSeq.current;
    const live = () => seq === helperSeq.current;
    for (const { q, ask } of steps) {
      if (!live()) return false;
      bankAsked.current.add(q.id);
      if (ask) {
        void prepLine(q);
        await headsUp(q.asker);
        if (!live()) { setClassmateSaying(null); return false; }
        const ok = await cues.play({ text: await lineFor(q), who: q.asker });
        setClassmateSaying(null);
        if (!ok || !live()) return false;
      }
      tracking.track('tutor_decision', { action: 'bank_answer', q: q.q.slice(0, 120), asker: ask ? q.asker : 'learner' });
      variantMode.current = 'narrated';
      variantAfter.current = null;
      setVariant({ title: '', body: '', narration: '', slide: q.slide, variant: 'answer' });
      if (steps[0].q === q) detourAt.current = Date.now();   // (the clock for a quick "Back to the lesson")
      const brief = short && SHORT_ANSWERS ? shortAnswer(q.slide) : null;
      if (brief) {
        setHelperActive(speakingOrder(q.slide)[0]?.id ?? null);
        const ok = await cues.play(brief);
        if (!ok || !live()) { setHelperActive(null); return false; }
      } else for (const el of speakingOrder(q.slide)) {
        if (!live()) return false;
        setHelperActive(el.id);
        const ok = await cues.play({ text: spokenText(el), url: currentAudio(el, 'normal') });
        if (!ok || !live()) { setHelperActive(null); return false; }
      }
      setHelperActive(null);
    }
    return live();
  };
  /** The answer slides go (the slide morphs back); resolves once it has */
  const endDetour = useCallback(() => {
    helperSeq.current++;
    setHelperActive(null);
    setVariant(null);
    return new Promise<void>((r) => setTimeout(r, MORPH_BACK_MS));
  }, [helperSeq, setHelperActive, setVariant]);

  /** A library picture for the learner's question (when the bank has no answer for it): quick, or null */
  const pictureFor = useCallback(async (question: string, exclude: string[]) => {
    try {
      const res = await fetch('/api/bank/picture', {
        method: 'POST', headers: learnerHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ question, exclude }), signal: AbortSignal.timeout(4000),
      });
      return res.ok ? ((await res.json()).picture ?? null) as { url: string; description: string; credit?: string; creditUrl?: string } | null : null;
    } catch {
      return null;
    }
  }, []);
  // The combined answer slide while the professor's live answer to the learner comes in: its words go in their area
  const together = useRef<{ question: string; live: boolean } | null>(null);
  useEffect(() => {
    const t = together.current;
    const x = tutor.exchange;
    if (!t?.live || !x || x.question !== t.question || !x.answer) return;
    const gist = answerGist(x.answer);
    if (gist) setVariant((v) => (v?.slide?.id === TOGETHER_ID ? { ...v, slide: setAreaText(v.slide, 0, gist) } : v));
  }, [tutor.exchange, setVariant]);

  return {
    bankList, bankAsked, homeSlide, lastSaid, prepLine, lineFor, matchBank, openQuestions, scoredAgainst, closestTo, runDetour, endDetour,
    pictureFor, together,
  };
}
export type QuestionBank = ReturnType<typeof useQuestionBank>;
