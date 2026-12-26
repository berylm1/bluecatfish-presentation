'use client';

import { useCallback } from 'react';
import { speakingOrder, spokenText } from '@/lib/canvas/queue';
import type { BankQuestion } from '@/lib/canvas/types';
import { CLASSMATES, type ClassmateId } from '@/lib/classmates';
import { currentAudio } from '@/lib/canvas/aiFields';
import { togetherSlide, areaIds, TOGETHER_ID } from '@/lib/canvas/together';
import { SHORT_ANSWERS, FOLLOW_UP_COOLDOWN_MS, FOLLOW_UPS_MAX, REACT_CHANCE } from '@/lib/settings';
import { shortAnswer, classmateBudget } from '@/lib/lesson/playing';
import { pickOne, SAME_QUESTION } from '@/lib/lesson/lines';
import type { Lesson } from '@/components/lesson/hooks/useLessonSetup';
import type { Memory } from '@/components/lesson/hooks/useLessonMemory';
import type { Screen } from '@/components/lesson/hooks/useLessonSettings';
import type { Playback } from '@/components/lesson/hooks/usePlayback';
import type { ChatLog } from '@/components/lesson/hooks/useChatLog';
import type { Speaking } from '@/components/lesson/hooks/useSpeaking';
import type { AnythingElse } from '@/components/lesson/hooks/useAnythingElse';
import type { Answers } from '@/components/lesson/hooks/useAnswers';
import type { QuestionBank } from '@/components/lesson/hooks/useQuestionBank';

/**
 * A question to the class: the learner's answered from the bank, related ones asked by the classmates, several answered
 * together on one slide, and "Tell me more".
 */
export function useClassQuestions({ lesson, now, screen, play, chatLog, speech, more, answers, bank }: { lesson: Lesson; now: Memory; screen: Screen; play: Playback; chatLog: ChatLog; speech: Speaking; more: AnythingElse; answers: Answers; bank: QuestionBank }) {
  const { learnerName, deck } = lesson;
  const {
    detourBusy, askTurn, classmateWho, mateTalkAt, setClassmateSaying, yourTurnRef, learnerQuestions, learnerAskedAt, topicsSeen, micRef,
    skipTranscript,
  } = now;
  const { classmateOnRef } = screen;
  const { tutor, tracking, cues, setVariant, variantNow, playerRef } = play;
  const { answerTo, exchangeRef, waitingOn, addLine } = chatLog;
  const { slideContext, headsUp, finishThenPause, mateSays, holdOn } = speech;
  const { answeredAt, setMore, moreAbout, offerMore, moreNext, moreTimer, setMoreOffer } = more;
  const { helperSeq, variantMode, variantAfter, detourAt, setHelperActive, answer, guidingOk, guideFirst, moveOn } = answers;
  const { together, bankAsked, prepLine, lineFor, bankList, pictureFor, matchBank, runDetour, endDetour } = bank;

  /**
   * The learner asked: the classmates ask their related questions (if any), then ONE slide answers them all,
   * laid out at once (lib/canvas/together.ts) from their answer slides. The learner's question first: its
   * recorded answer (the bank), else the professor's live answer (asked for at once, said after the
   * classmates) with a library picture; then each classmate's, recorded. That answer's part of the slide
   * is lit while it's said. Resolves true when all were said; false when cut short.
   */
  const runTogether = useCallback(async (question: string, best: BankQuestion | null, related: BankQuestion[],
    picture: Promise<{ url: string; description: string } | null>, ready?: () => Promise<void>): Promise<boolean> => {
    const seq = ++helperSeq.current;
    const live = () => seq === helperSeq.current;
    // the live answer is written while the classmates ask, and said after them
    let release = () => {};
    const gate = new Promise<void>((r) => { release = r; });
    const liveAnswer = best ? null : tutor.ask(question, slideContext() + (related.length ? '\nAnswer in 1 or 2 short sentences: classmates asked questions too, and you answer theirs next.' : ''), { holdUntil: gate, before: ready });
    together.current = { question, live: !best };
    detourBusy.current = true;
    const turn = askTurn.current;
    let finished = false;
    try {
      for (const q of related) {
        bankAsked.current.add(q.id);
        tracking.track('tutor_decision', { action: 'classmate_follow_up', q: q.q.slice(0, 120), who: q.asker }, { classmate_turns: 1 });
        classmateWho.current.push(q.asker);   // (counts for who has spoken least)
        mateTalkAt.current = Date.now();
        void prepLine(q);
        await headsUp(q.asker);
        if (!live()) { setClassmateSaying(null); return false; }
        const ok = await cues.play({ text: await lineFor(q), who: q.asker });
        setClassmateSaying(null);
        if (!ok || !live()) return false;
      }
      // (the picture has been looking while they asked)
      const pic = best ? null : await Promise.race([picture, new Promise<null>((r) => setTimeout(() => r(null), 1500))]);
      if (!live()) return false;
      const you = learnerName.trim() || 'You';
      const slide = togetherSlide([
        { who: you, q: question, from: best?.slide ?? null, picture: pic },
        ...related.map((q) => ({ who: CLASSMATES[q.asker].name, q: q.q, from: q.slide })),
      ]);
      tracking.track('tutor_decision', { action: 'bank_together', questions: 1 + related.length, learnerFromBank: !!best });
      variantMode.current = 'narrated';
      variantAfter.current = null;
      setVariant({ title: '', body: '', narration: '', slide, variant: 'answer' });
      detourAt.current = Date.now();   // (the clock for a quick "Back to the lesson")
      const lit = (i: number) => { const ids = areaIds(i); return slide.elements.some((e) => e.id === ids.text) ? ids.text : ids.media; };
      const say = async (q: BankQuestion, i: number, to: string) => {
        bankAsked.current.add(q.id);
        answerTo.current = to;
        setHelperActive(lit(i));
        const brief = SHORT_ANSWERS ? shortAnswer(q.slide) : null;
        if (brief) return (await cues.play(brief)) && live();
        for (const el of speakingOrder(q.slide)) {
          if (!live()) return false;
          if (!(await cues.play({ text: spokenText(el), url: currentAudio(el, 'normal') })) || !live()) return false;
        }
        return true;
      };
      if (best) { if (!(await say(best, 0, you))) return false; }
      else {
        answerTo.current = you;
        setHelperActive(lit(0));
        release();
        let { superseded } = await liveAnswer!;
        // cut off, but nothing took over (no new question, not "Back to the lesson"): asked again, once
        if (superseded && live() && turn === askTurn.current) {
          ({ superseded } = await tutor.ask(question, slideContext() + (related.length ? '\nAnswer in 2 or 3 short sentences: classmates asked questions too, and you answer theirs next.' : '')));
        }
        if (superseded || !live()) return false;
      }
      for (const [i, q] of related.entries()) if (!(await say(q, i + 1, CLASSMATES[q.asker].name))) return false;
      finished = live();
      return finished;
    } finally {
      release();
      // (cut short: the held answer isn't said later; unless a newer question's answer is the one going now)
      if (!finished && liveAnswer && exchangeRef.current?.question === question) tutor.cancel();
      together.current = null;
      answerTo.current = null;
      detourBusy.current = false;
      setHelperActive(null);
    }
  }, [cues, tutor, slideContext, tracking, learnerName, answerTo, askTurn, bankAsked, classmateWho, detourAt, detourBusy, exchangeRef, helperSeq, mateTalkAt, setClassmateSaying, setHelperActive, setVariant, together, variantAfter, variantMode]);

  /**
   * The learner asks: the classmates may ask related questions (fewer the more the learner asks), and one
   * slide answers them all (runTogether). Alone, a close bank question: its own answer slide, at once.
   * Then on to what comes next (moveOn).
   */
  const askClass = useCallback(async (question: string) => {
    // (in the middle of a hands-on box the slide stays put: turning it into another slide would start the box over)
    if (!bankList.length || yourTurnRef.current) { answer(question); return; }
    // A guiding question first, when it's one they can work out: then the professor answers it himself, building on
    // what they said (not a ready-made answer slide, which can't)
    if (guidingOk(question)) {
      const g = await guideFirst(question);
      if (g === false) return;
      if (g) { void answer(question, { guided: g }); return; }
    }
    learnerQuestions.current++;
    mateTalkAt.current = Date.now();
    learnerAskedAt.current = Date.now();
    tracking.track('tutor_question', { question: question.slice(0, 300) }, { questions: 1 });
    const quiet = finishThenPause();
    const my = ++askTurn.current;
    const budget = classmateBudget(learnerQuestions.current - 1, topicsSeen.current.size);
    const exclude = deck.slides.flatMap((sl) => sl.elements.flatMap((e) => (e.type === 'image' ? [e.src] : [])));
    const picture = pictureFor(question, exclude);   // (only used if the bank has no answer for it)
    const cooling = Date.now() - answeredAt.current < FOLLOW_UP_COOLDOWN_MS;
    const followUps = classmateOnRef.current && !cooling ? Math.min(FOLLOW_UPS_MAX, budget.followUps) : 0;
    if (cooling && classmateOnRef.current && budget.followUps > 0) tracking.track('tutor_decision', { action: 'follow_up_cooldown' });
    // (the wait, the lesson finishing its sentence and the bank looked up: "Professor Marine … thinking" in the chat;
    // was nothing for up to ~9 s, seen live)
    const ready = holdOn(quiet);   // ("let me think", when it takes a while)
    const { best, related } = await waitingOn('professor', (async () => { const r = await matchBank(question, followUps); await quiet; return r; })());
    if (my !== askTurn.current) { void ready(); return; }   // another question (or command) came meanwhile
    // (a recorded answer, or a classmate, speaks next; the professor's live answer waits for `ready` itself)
    if (best || related.length) { await ready(); if (my !== askTurn.current) return; }
    if (best) tracking.track('tutor_decision', { action: 'bank_match', q: best.q.slice(0, 120) }, { bank_answers: 1 });
    const done = best && !related.length ? await runDetour([{ q: best, ask: false }], true) : await runTogether(question, best, related, picture, ready);
    void ready();
    if (done) {
      // what each answer was about ("Tell me more"): one per question; on a slide of several, each on its own area
      const many = related.length > 0;
      const you = learnerName.trim() || 'You';
      setMore([
        best ? { key: best.id, label: you, kind: 'bank' as const, q: best, ...(many ? { area: 0 } : {}) } : { key: 'live', label: you, kind: 'live' as const, question, ...(many ? { area: 0 } : {}) },
        ...related.map((q, i) => ({ key: q.id, label: CLASSMATES[q.asker].name, kind: 'bank' as const, q, area: i + 1 })),
      ]);
    }
    if (my !== askTurn.current) return;
    if (!done) {
      // cut short by something that didn't take over (no new question, not "Back to the lesson"): the answer
      // slide doesn't stay up on its own (was: left there, "…", with the lesson stopped)
      if (variantNow.current?.variant === 'answer') { await endDetour(); if (my === askTurn.current) playerRef.current.resume(); }
      return;
    }
    // (SHORT_ANSWERS: the answer slide stays up while "Anything else?" is asked: "Tell me more" is on it)
    const keepUp = SHORT_ANSWERS && moreAbout.current.length > 0 && variantNow.current?.variant === 'answer';
    if (!keepUp) await endDetour();
    // now and then a classmate says it helped them too (not after their own follow-ups: they've spoken)
    if (my === askTurn.current && classmateOnRef.current && !related.length && Math.random() < REACT_CHANCE) {
      const who: ClassmateId = Math.random() < 0.5 ? 'maya' : 'leo';
      classmateWho.current.push(who);
      tracking.track('tutor_decision', { action: 'classmate_react', who });
      await mateSays(who, pickOne(SAME_QUESTION));
    }
    if (my === askTurn.current) void offerMore(keepUp ? () => { void endDetour().then(moveOn); } : moveOn);
  }, [offerMore, bankList, answer, guidingOk, guideFirst, tracking, finishThenPause, matchBank, runDetour, runTogether, endDetour, moveOn, pictureFor, deck, setMore, learnerName, waitingOn, answeredAt, askTurn, classmateOnRef, classmateWho, learnerAskedAt, learnerQuestions, mateTalkAt, moreAbout, playerRef, topicsSeen, variantNow, yourTurnRef]);

  /**
   * "Tell me more" (SHORT_ANSWERS): the full answer to one of the questions just answered. A bank answer: its slide's
   * whole narration (its area lit on a "Your questions" slide); the professor's live answer: a fuller one. Then
   * "Anything else?" is back (without saying it again), with the other questions' chips.
   */
  const tellMore = useCallback(async (key: string) => {
    const item = moreAbout.current.find((m) => m.key === key);
    const next = moreNext.current;
    if (!item || !next) return;
    // the offer pauses (not ended: its "what's next" stays), this chip goes (each once)
    moreNext.current = null;
    if (moreTimer.current) clearTimeout(moreTimer.current);
    moreTimer.current = null;
    setMoreOffer(false);
    const mic = micRef.current;
    if (mic.status === 'listening' || mic.status === 'processing') { skipTranscript.current = true; if (mic.status === 'listening') mic.talk(); }
    setMore(moreAbout.current.filter((m) => m.key !== key));
    addLine('you', 'Tell me more' + (item.label && item.area !== undefined ? ` (${item.label}'s question)` : ''));
    tracking.track('tutor_decision', { action: 'tell_more', kind: item.kind });
    const my = ++askTurn.current;
    if (item.kind === 'bank') {
      const slide = variantNow.current?.variant === 'answer' ? variantNow.current.slide : null;
      if (slide && item.area !== undefined) {
        const ids = areaIds(item.area);
        setHelperActive(slide.elements.some((e) => e.id === ids.text) ? ids.text : ids.media);
      }
      for (const el of speakingOrder(item.q.slide)) {
        if (item.area === undefined) setHelperActive(el.id);
        if (!(await cues.play({ text: spokenText(el), url: currentAudio(el, 'normal') })) || my !== askTurn.current) { setHelperActive(null); return; }
      }
      setHelperActive(null);
    } else {
      // (asked as the chat line above says it, so it shows once; the answer slide, if up, takes the fuller answer's words)
      const onSlide = variantNow.current?.slide?.id === TOGETHER_ID;
      if (onSlide) together.current = { question: 'Tell me more', live: true };
      const { superseded } = await tutor.ask('Tell me more', slideContext() +
        `\nThe learner asked: "${item.question.slice(0, 300)}". You gave a short answer. Now give the fuller answer: 3 or 4 short sentences, ` +
        'adding what you left out (don\'t repeat the short answer).', { remember: 'Tell me more about that.' });
      if (onSlide && together.current?.question === 'Tell me more') together.current = null;
      if (superseded) return;
    }
    if (my === askTurn.current) void offerMore(next, true);
  }, [addLine, tracking, cues, tutor, slideContext, offerMore, setMore, askTurn, micRef, moreAbout, moreNext, moreTimer, setHelperActive, setMoreOffer, skipTranscript, together, variantNow]);

  return { askClass, tellMore };
}
export type ClassQuestions = ReturnType<typeof useClassQuestions>;
