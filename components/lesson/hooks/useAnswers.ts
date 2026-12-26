'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import type { Variant } from '@/components/canvas/VariantOverlay';
import { speakingOrder, spokenText, activityReady } from '@/lib/canvas/queue';
import type { Slide } from '@/lib/canvas/types';
import { learnerHeaders } from '@/lib/learnerSession';
import { ownHelper } from '@/lib/canvas/morph';
import { currentAudio } from '@/lib/canvas/aiFields';
import { lessonParts } from '@/lib/canvas/parts';
import { GUIDING_QUESTIONS, GUIDE_MAX, GUIDE_GAP_MS, GUIDE_WAIT_MS, MORPH_HELPERS, HELPER_THEN_NEXT, RESUME_AFTER_ANSWER, TALK_RULES } from '@/lib/settings';
import { featureOn } from '@/lib/canvas/profile';
import { JUST_TELL } from '@/lib/lesson/heard';
import { guideFor } from '@/lib/lesson/ask';
import { MIN_VISUAL_MS, MORPH_BACK_MS, BACK_QUICK_MS } from '@/lib/lesson/timings';
import { SPEAKING } from '@/lib/lesson/playing';
import { QUICK_TURN, QUICK_TURN_INVITE } from '@/lib/lesson/lines';
import { isIntroId } from '@/lib/canvas/intro';
import type { Lesson } from '@/components/lesson/hooks/useLessonSetup';
import type { Memory } from '@/components/lesson/hooks/useLessonMemory';
import type { Screen } from '@/components/lesson/hooks/useLessonSettings';
import type { Playback } from '@/components/lesson/hooks/usePlayback';
import type { Confusion } from '@/components/lesson/hooks/useConfusion';
import type { ChatLog } from '@/components/lesson/hooks/useChatLog';
import type { Speaking } from '@/components/lesson/hooks/useSpeaking';
import type { Floor } from '@/components/lesson/hooks/useFloor';
import type { AnythingElse } from '@/components/lesson/hooks/useAnythingElse';

/**
 * The professor answers: a question (with a guiding question first, or a board drawn for it), "another way to see it",
 * a slide asked for, and going back to the lesson after.
 */
export function useAnswers({ lesson, now, screen, play, conf, chatLog, speech, floor, more }: { lesson: Lesson; now: Memory; screen: Screen; play: Playback; conf: Confusion; chatLog: ChatLog; speech: Speaking; floor: Floor; more: AnythingElse }) {
  const { deck, isStatic, study, profile, topicOf, slideText, learnerName, betterTalk, guessFirst } = lesson;
  const {
    yourTurnRef, meter, finnCheck, setFinnWaiting, resumeAfterTurn, micRef, setFinnReply, finnHow, learnerQuestions, learnerAskedAt, finnBusy,
    setActivityHint, midResume, askTurn, activitiesDone, patient, helpComing } = now;
  const { interruptOn } = screen;
  const { playerRef, tracking, cuesRef, setVariant, tutor, skipLock, cues, variant, playCue } = play;
  const { feel, noteStruggle } = conf;
  const { waitingOn, tutorBusyRef, answerTo } = chatLog;
  const { finishThenPause, slideContext, findVariant, act, queueLine, holdOn } = speech;
  const { finnVerdict, takeOverFromFinn } = floor;
  const { setMore, offerMore } = more;

  /** The professor's drawing for a question, or null (no drawing helps, too slow, or rate-limited). */
  const fetchBoard = useCallback(async (question: string, topic: string, onSlide: string): Promise<Slide | null> => {
    try {
      const res = await fetch('/api/tutor/board', {
        method: 'POST',
        headers: learnerHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ question, topic, slideText: onSlide }),
        signal: AbortSignal.timeout(15000),
      });
      return res.ok ? ((await res.json()).board ?? null) : null;
    } catch {
      return null;
    }
  }, []);

  // The lesson's ready-made parts (texts, pictures, charts, numbered), for a slide made on the spot
  const parts = useMemo(() => lessonParts(deck), [deck]);
  /** A slide for the question from the lesson's own parts (/api/tutor/compose), or null (nothing fits, too slow, or rate-limited) */
  const composeSlide = useCallback(async (question: string): Promise<Slide | null> => {
    if (parts.length < 2) return null;
    try {
      const res = await waitingOn('professor', fetch('/api/tutor/compose', {
        method: 'POST', headers: learnerHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ question, parts }), signal: AbortSignal.timeout(12000),
      }));
      return res.ok ? ((await res.json()).slide ?? null) : null;
    } catch {
      return null;
    }
  }, [parts, waitingOn]);

  /** A question (not a command): the professor answers, then the lesson carries on. Resolves false if it was talked over. */
  // A guiding question before the answer (GUIDING_QUESTIONS): how many so far, and when the last was
  const guidesUsed = useRef(0);
  const lastGuideAt = useRef(0);
  /** Might this question get a guiding question first? (the AI then decides if it's one they can work out) */
  const guidingOk = useCallback((question: string) => {
    if (!GUIDING_QUESTIONS || isStatic || study || !featureOn(profile, 'guidingQuestions', deck.lessonId)) return false;
    if (guidesUsed.current >= GUIDE_MAX || Date.now() - lastGuideAt.current < GUIDE_GAP_MS || JUST_TELL.test(question)) return false;
    if (question.trim().split(/\s+/).length < 4 || yourTurnRef.current !== null) return false;
    // (a learner who's struggling gets the answer: no puzzle on top)
    const topic = topicOf[playerRef.current.slideIndex] ?? 0;
    return meter.current.overall().level !== 'confused' && meter.current.topic(topic).level === 'clear';
  }, [isStatic, study, profile, deck.lessonId, topicOf, meter, playerRef, yourTurnRef]);
  /**
   * The guiding question (GUIDING_QUESTIONS): the professor asks it, waits for the learner (typed, said, "Just tell me"),
   * and the answer's instructions say what happened. null: none (not one to work out); false: they moved on, or talked over it
   */
  const guideFirst = useCallback(async (question: string): Promise<string | null | false> => {
    const quiet = finishThenPause();
    // (what's on screen, and what the lesson has taught so far: the clue can be on an earlier slide)
    const at = playerRef.current.slideIndex;
    const taught = deck.slides.slice(Math.max(0, at - 6), at).map((_, k, list) => slideText(at - list.length + k)).filter(Boolean).join(' | ').slice(-1500);
    // (the moment it takes: "… thinking" in the chat, as for any answer)
    const ready = holdOn(quiet);   // ("let me think", when it takes a while)
    const ask = await waitingOn('professor', guideFor(question, `${slideContext()}${taught ? `\nTaught just before: ${taught}` : ''}`));
    await ready();
    if (!ask || finnCheck.current !== null) return null;
    guidesUsed.current++;
    lastGuideAt.current = Date.now();
    tracking.track('tutor_decision', { action: 'guide_ask', question: question.slice(0, 200), ask: ask.slice(0, 200) });
    await quiet;
    if (!(await cuesRef.current.play({ text: ask }))) return false;
    const mine = await new Promise<string | null>((resolve) => {
      finnCheck.current = resolve;
      setFinnWaiting('guide');
      if (interruptOn) { resumeAfterTurn.current = false; micRef.current.talk(); }
      patient(() => {
        if (finnCheck.current !== resolve) return;
        finnCheck.current = null;
        setFinnWaiting(false);
        setFinnReply('');
        finnHow.current = 'button';
        resolve('');
      }, GUIDE_WAIT_MS);
    });
    if (mine === null) return false;
    const tried = !!mine.trim() && finnHow.current !== 'button' && !JUST_TELL.test(mine);
    tracking.track('tutor_decision', { action: 'guide_answer', tried, answer: tried ? mine.slice(0, 200) : '' });
    return `\nBefore answering, you asked the learner a guiding question: "${ask}". ` + (tried
      ? `They answered: "${mine.slice(0, 400)}". Now answer their question, building on what they said: if they worked it out, tell them so ` +
        'warmly and confirm it in a sentence; if partly, say what they got right and finish it; if not, kindly give the answer. Never say "wrong".'
      : 'They wanted the answer straight away, or said nothing: just answer it, warmly, without asking again.');
  }, [finishThenPause, slideContext, tracking, interruptOn, deck, slideText, waitingOn, cuesRef, finnCheck, finnHow, micRef, playerRef, resumeAfterTurn, setFinnReply, setFinnWaiting, holdOn]);
  const answer = useCallback(async (question: string, opts: {
    /** A classmate asked it (their name): not counted as the learner's question */
    asker?: string;
    /** false: don't carry on with the lesson afterwards (the caller decides what's next) */
    resume?: boolean;
    /** Already counted (the question bank looked it up first) */
    counted?: boolean;
    /** More for the professor to go on (a classmate's guess or opinion he follows on from) */
    note?: string;
    /** A guiding question was asked first (what was said: for the answer), or '' (none: asked, or not to be) */
    guided?: string;
  } = {}): Promise<boolean> => {
    if (!opts.asker && !opts.counted) learnerQuestions.current++;
    if (!opts.asker) learnerAskedAt.current = Date.now();
    if (!opts.counted) tracking.track('tutor_question', { question: question.slice(0, 300), ...(opts.asker ? { asker: opts.asker } : {}) }, opts.asker ? undefined : { questions: 1 });
    // was: pause at once (mid-word). Now the sentence finishes while the answer is being written.
    const quiet = finishThenPause();
    // A guiding question first (GUIDING_QUESTIONS), when it's one they can work out (askClass may have asked it already)
    let guided = opts.guided ?? '';
    if (!opts.asker && opts.guided === undefined && guidingOk(question)) {
      const g = await guideFirst(question);
      if (g === false) return false;   // moved on, or talked over: their next turn decides
      guided = g ?? '';
    }
    // The professor draws while answering: a board the slide morphs into
    // (a chart, a comparison, steps), when a drawing helps
    const base = deck.slides[playerRef.current.slideIndex];
    // In the middle of a hands-on box the slide stays as it is: turning it into a board
    // (or another slide) and back would start the box over
    const handsOn = yourTurnRef.current !== null;
    // (not for a two-word "why not?": a paid call each time, and nothing to draw)
    // ONE visual per answer: the drawing if there is one, else an authored slide on it.
    // (was: both looked up at once and each shown as it arrived, so the slide
    // jumped to the authored slide and then again to the board)
    let answering = true;   // a visual that arrives after the answer is over isn't shown
    let shownAt = 0;        // when it went up (it stays at least MIN_VISUAL_MS, so it never just flashes)
    if (MORPH_HELPERS && base && !handsOn) {
      const wantBoard = question.trim().split(/\s+/).length >= 3;
      Promise.all([
        // a slide from the lesson's own parts (quick: the AI only picks and places them), else a board drawn from scratch
        wantBoard ? composeSlide(question).then((made) => made ?? fetchBoard(question, base.topic ?? '', slideText(playerRef.current.slideIndex))) : Promise.resolve(null),
        // Not for Finn's questions: the authored slide is the "I'm lost" help slide, and the
        // learner isn't lost when a classmate asks (was: Finn spoke, the help slide came up)
        opts.asker ? Promise.resolve(null) : findVariant('confused', question, question),
      ]).then(([board, slide]) => {
        if (!answering) return;
        variantMode.current = 'answer';
        if (board || slide) shownAt = Date.now();
        if (board) {
          tracking.track('tutor_decision', { action: 'board', title: String(board.elements[0]?.type === 'text' ? board.elements[0].text : '') });
          // keeps the slide's background, so it's the slide turning into the board (a slide from parts keeps its own: its text is dark)
          setVariant({ title: '', body: '', narration: '', variant: 'board', slide: { ...board, id: `${base.id}~board`, background: board.id === 'spot' ? board.background : base.background } });
        } else if (slide) {
          tracking.track('tutor_decision', { action: 'slide_with_answer', title: slide.title });
          setVariant(slide);
        }
      });
    }
    const context = slideContext() + (opts.asker
      ? `\nThis question is from ${opts.asker}, a classmate (not the learner). Answer ${opts.asker} by name, as a teacher answers a student in class.` +
        (learnerName.trim() ? ` Don't call ${opts.asker} ${learnerName.trim()}: ${learnerName.trim()} is the learner, not who asked.` : '')
      : '') + (opts.note ? `\n${opts.note}` : '') + guided;
    const ready = opts.asker ? undefined : holdOn(quiet);
    const { decision, superseded } = await tutor.ask(question, context, { holdUntil: quiet, asker: opts.asker, before: ready });
    void ready?.();   // (talked over before a word was said: no "let me think" now)
    answering = false;
    // A drawing that arrived near the end of the answer stays up a moment before the slide turns back
    const left = shownAt && !superseded ? MIN_VISUAL_MS - (Date.now() - shownAt) : 0;
    if (left > 0) await new Promise((r) => setTimeout(r, left));
    if (variantMode.current === 'answer') setVariant(null);
    if (superseded) return false;   // talked over the answer: the next turn decides what happens
    // The caller goes on to something else (Finn's turn → "How did that section go?"): let the
    // board morph back first (was: the self-check popped up mid-morph over a redrawing slide)
    if (opts.resume === false) { if (shownAt) await new Promise((r) => setTimeout(r, MORPH_BACK_MS + 250)); return true; }
    if (decision) tracking.track('tutor_decision', { action: decision });
    const carryOn = () => {
      const now = playerRef.current;
      if (decision === 'simplify') now.simplify();
      else if (decision === 'advance' && !(skipLock && now.slideIndex + 1 > now.furthest())) now.nextSlide();
      else if (decision === 'repeat') now.repeat();
      else now.resume();
    };
    // the learner's own question: "Anything else, or shall we go on?" first, with "Tell me more" (a classmate's: straight on)
    if (opts.asker) carryOn(); else { setMore([{ key: 'live', label: '', kind: 'live', question }]); void offerMore(carryOn); }
    return true;
  }, [tutor, slideContext, tracking, findVariant, finishThenPause, deck, slideText, learnerName, composeSlide, offerMore, skipLock, setMore, guidingOk, guideFirst, learnerAskedAt, learnerQuestions, playerRef, setVariant, yourTurnRef, holdOn]);

  /**
   * The learner is lost: show a reviewed variant slide for this topic if there
   * is one (e.g. the authored PDF deck slide), otherwise play the plain
   * version of what was just said.
   */
  /** Shows a variant slide and narrates it; then `after` (default: the lesson resumes). */
  const presentVariant = useCallback(async (found: Variant, after?: () => void) => {
    setVariant(found);
    variantMode.current = 'narrated';
    variantAfter.current = after ?? null;
    if (found.slide) {
      // The slide's own helper: each speaking box in turn, highlighted while it's said
      const seq = ++helperSeq.current;
      const boxes = speakingOrder(found.slide);
      for (const el of boxes) {
        if (seq !== helperSeq.current) return;
        setHelperActive(el.id);
        const played = await cues.play({ text: spokenText(el), url: currentAudio(el, 'normal') });
        if (!played || seq !== helperSeq.current) { setHelperActive(null); return; }   // closed or talked over
      }
      setHelperActive(null);
      if (boxes.length && seq === helperSeq.current) closeVariant(true);
      return;   // nothing to say: it stays up until "Got it, back to the lesson"
    }
    // A live explanation (the professor teaches from the slide) beats the stored clip
    const ok = await cues.play(found.live_narration
      ? { text: found.live_narration }
      : { text: found.narration, url: found.audio_url });
    if (ok) closeVariant(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cues]);

  /** The helper for slide i: its own, or for a hands-on slide the nearest earlier slide's in the same topic. */
  const helperFor = useCallback((i: number): Slide | null => {
    const s = deck.slides[i];
    // (a helper that says nothing isn't used: it sat there silent until "Got it". The other ways to see it come next)
    const speaks = (h: Slide | null) => (h && speakingOrder(h).length ? h : null);
    const own = s ? speaks(ownHelper(s)) : null;
    if (own || !s?.elements.some((e) => e.type === 'activity')) return own;
    for (let j = i - 1; j >= 0 && topicOf[j] === topicOf[i]; j--) {
      const h = speaks(ownHelper(deck.slides[j]));
      if (h) return h;
    }
    return null;
  }, [deck, topicOf]);

  /** count: false when the learner already said so another way (the section check's "another way?" offer) */
  const confused = useCallback(async (after?: () => void, mood?: 'confused' | 'frustrated', count = true) => {
    if (isStatic) { after?.(); return; }   // (static: no other way to see it)
    tracking.track('confusion_click', {}, { confusion_marks: 1 });
    if (count) feel('lost');
    noteStruggle(undefined, false);   // ("I'm lost": another way to see it now; a classmate's question at the topic's end, not right after it)
    if (finnBusy.current) { finnVerdict(null, 'button'); takeOverFromFinn(); if (tutorBusyRef.current) tutor.cancel(); }
    // Stuck on a hands-on box: the professor says what to do again and the hand shows how (what's done stays done)
    if (yourTurnRef.current) {
      tracking.track('tutor_decision', { action: 'activity_hint' });
      setActivityHint((n) => n + 1);
      playerRef.current.repeat();
      return;
    }
    const p = playerRef.current;
    if (SPEAKING.includes(p.status)) p.pause();
    const s = deck.slides[p.slideIndex];
    const state = mood ?? (tracking.state().last_state === 'frustrated' ? 'frustrated' : 'confused');
    // The slide's own helper (made in the editor or drafted by the AI) comes first;
    // on a hands-on slide (which has none), the helper of the slide that taught it
    const own = MORPH_HELPERS ? helperFor(p.slideIndex) : null;
    if (own) {
      tracking.track('tutor_decision', { action: 'helper', byAI: !!s?.helper?.byAI, state });
      presentVariant({ title: '', body: '', narration: '', slide: own, variant: 'helper' }, after);
      return;
    }
    const ready = holdOn(Promise.resolve(), true);
    helpComing.current = true;
    const found = await findVariant(state, s?.topic ?? '', slideText(p.slideIndex), true).finally(() => { helpComing.current = false; });
    await ready();
    if (found) {
      tracking.track('tutor_decision', { action: 'variant', variant: found.variant, title: found.title, state });
      presentVariant(found, after);
      return;
    }
    tracking.track('tutor_decision', { action: 'plain' });
    act('cmd_simplify', () => playerRef.current.simplify());
  }, [deck, slideText, tracking, act, findVariant, presentVariant, helperFor, noteStruggle, feel, finnBusy, playerRef, setActivityHint, tutorBusyRef, yourTurnRef, holdOn]);

  /** "show me the slide (on X)": the authored slide for X (or this topic), narrated, then back to the lesson. */
  const showSlide = useCallback(async (query: string) => {
    tracking.track('deck_command', { kind: 'showSlide', query });
    const p = playerRef.current;
    if (SPEAKING.includes(p.status)) p.pause();
    const s = deck.slides[p.slideIndex];
    const found = query
      ? await findVariant('confused', query, query, true)
      : await findVariant('confused', s?.topic ?? '', slideText(p.slideIndex), true);
    if (found) {
      tracking.track('tutor_decision', { action: 'show_slide', title: found.title });
      presentVariant(found);
    } else {
      act('cmd_notFound', () => { if (!yourTurnRef.current) playerRef.current.release(); playerRef.current.resume(); });
    }
  }, [deck, slideText, tracking, act, findVariant, presentVariant, playerRef]);

  const variantAfter = useRef<(() => void) | null>(null);   // what happens once the variant slide is done
  const helperSeq = useRef(0);   // bumped to stop narrating a helper box by box
  const [helperActive, setHelperActive] = useState<string | null>(null);   // the helper box being said
  // 'narrated': the professor explains the slide itself. 'answer': it's up while
  // the professor answers a question, and goes away with the answer.
  const variantMode = useRef<'narrated' | 'answer'>('narrated');
  /** heard: the "another way" slide was said to its end (not closed by the learner, or with ⏮) */
  function closeVariant(heard = false) {
    if (variantMode.current === 'answer') { setVariant(null); return; }   // the answer carries on; the lesson resumes after it
    // Answer slides (the question bank): the answers stop, and the lesson moves on to what comes next
    // (was: back to the slide it came from, where the learner heard again what had just been answered)
    const answers = variant?.variant === 'answer';
    if (answers && (tutorBusyRef.current || tutor.speaking || tutor.thinking)) tutor.cancel();
    answerTo.current = null;
    cues.stop();
    setVariant(null);
    helperSeq.current++;
    setHelperActive(null);
    const after = variantAfter.current;
    variantAfter.current = null;
    // was: if (after) after(); — moving to another slide at once cut the morph back short
    if (after) { if (MORPH_HELPERS) setTimeout(after, MORPH_BACK_MS); else after(); }
    else if (answers && midResume.current) {
      // a classmate's mid-topic question: on to the next box of the slide
      midResume.current = false;
      setTimeout(() => playerRef.current.nextClip(), MORPH_BACK_MS);
    }
    else if (answers) {
      askTurn.current++;
      // back at once (they didn't stay for the answers): the slide they asked on picks up where it was
      if (Date.now() - detourAt.current < BACK_QUICK_MS) setTimeout(() => playerRef.current.resume(), MORPH_BACK_MS);
      else setTimeout(moveOn, MORPH_BACK_MS);
    }
    // asked for at the guess before a topic: nothing of the slide has been taught yet, so on into it, not past it
    else if (guessFirst && isIntroId(playerRef.current.activeId)) { playerRef.current.release(); playerRef.current.nextClip(); }
    else if (heard === true && HELPER_THEN_NEXT) {
      // "Another way to see it" was heard to its end: on from there (was: back to the slide it came from, which was
      // then said again from where it stopped). Its hands-on box, if it has one still to do; the topic's end (the
      // classmates' turn decides what's next); else straight to the next slide
      const p = playerRef.current;
      const at = p.slideIndex;
      const box = deck.slides[at]?.elements.find((e) => e.type === 'activity' && activityReady(e) && !activitiesDone.current.has(e.id));
      const lastOfTopic = at + 1 >= deck.slides.length || topicOf[at + 1] !== topicOf[at];
      tracking.track('tutor_decision', { action: 'helper_then', to: box && p.clipOf(box.id) >= 0 ? 'hands_on' : lastOfTopic ? 'topic_end' : 'next_slide' });
      if (box && p.clipOf(box.id) >= 0) p.jumpTo(box.id);
      else if (lastOfTopic) p.endSlide();
      else p.goToSlide(at + 1);
    }
    else playerRef.current.resume();
  }
  const detourAt = useRef(0);  // when the answers (the question bank's) began
  /**
   * After a question: on to what comes next, not back into the slide it was asked on (the learner would hear
   * again what was just answered). A hands-on box still to do on the slide: straight to it; with no
   * instructions again when the learner seems to get it (no "I'm lost", repeats or simpler-please here).
   */
  const moveOn = useCallback(() => {
    const p = playerRef.current;
    // back to where the lesson stopped for the question: the sentence that was cut off is said again, and the rest
    // of the slide follows (was: on to its hands-on box or past the rest of the slide, so what came between was never heard)
    if (RESUME_AFTER_ANSWER) { p.resume(); return; }
    const box = deck.slides[p.slideIndex]?.elements.find((e) => e.type === 'activity' && activityReady(e) && !activitiesDone.current.has(e.id));
    if (box && p.clipOf(box.id) >= 0) {
      const st = tracking.state();
      const getsIt = !st.confusion_marks && !st.simplify_requests && !st.repeats && st.self_check !== 'lost' && st.self_check !== 'kind';
      tracking.track('tutor_decision', { action: 'to_hands_on', quick: getsIt });
      p.jumpTo(box.id, getsIt);
      if (getsIt) queueLine(() => playCue({ text: betterTalk && TALK_RULES ? QUICK_TURN_INVITE : QUICK_TURN }));
      return;
    }
    p.endSlide();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deck, tracking]);

  return {
    fetchBoard, guidingOk, guideFirst, answer, presentVariant, helperFor, confused, showSlide, variantAfter, helperSeq, helperActive,
    setHelperActive, variantMode, closeVariant, detourAt, moveOn,
  };
}
export type Answers = ReturnType<typeof useAnswers>;
