'use client';

import { useEffect, useRef, useCallback, useState } from 'react';
import type { SelfCheckRating } from '@/lib/learnerState';
import { shownWords } from '@/lib/canvas/queue';
import { SELF_CHECK, ADAPTIVE_SECTION_CHECK, OFFER_AFTER_GOT } from '@/lib/settings';
import { t } from '@/lib/uiText';
import { SIGNALS } from '@/lib/confusion';
import { REPLAY_ASK_SKIPPED, SMOOTH_LINE, SELF_CHECK_SAID, REPLAY_ASK_LOST, REPLAY_ASK_KIND, REPLAY_ASK_GOT } from '@/lib/lesson/lines';
import { HELPER_USED_MS } from '@/lib/lesson/timings';
import type { Lesson } from '@/components/lesson/hooks/useLessonSetup';
import type { Memory } from '@/components/lesson/hooks/useLessonMemory';
import type { Screen } from '@/components/lesson/hooks/useLessonSettings';
import type { Playback } from '@/components/lesson/hooks/usePlayback';
import type { Confusion } from '@/components/lesson/hooks/useConfusion';
import type { ChatLog } from '@/components/lesson/hooks/useChatLog';
import type { Speaking } from '@/components/lesson/hooks/useSpeaking';
import type { Floor } from '@/components/lesson/hooks/useFloor';
import type { Answers } from '@/components/lesson/hooks/useAnswers';
import type { QuestionBank } from '@/components/lesson/hooks/useQuestionBank';
import type { Classmates } from '@/components/lesson/hooks/useClassmates';

/**
 * The end of a part: "How did that section go?", the offer of another way to see it, and a leftover question.
 */
export function useSectionCheck({ lesson, now, screen, play, conf, chatLog, speech, floor, answers, bank, mates }: { lesson: Lesson; now: Memory; screen: Screen; play: Playback; conf: Confusion; chatLog: ChatLog; speech: Speaking; floor: Floor; answers: Answers; bank: QuestionBank; mates: Classmates }) {
  const { topicOf, study, isStatic, deck, slideText } = lesson;
  const { meter, checked, finnBusy, midResume, detourBusy, setClassmateSaying, helperUsed, carried, mateTalkAt, classmateWho, shaky } = now;
  const { classmateOnRef, calmRef } = screen;
  const { tracking, cuesRef, playerRef, setSelfCheck, tutor, variantNow, setVariant, player, variant, selfCheck, cues } = play;
  const { meterNow, feel, noteStruggle } = conf;
  const { tutorBusyRef, addLine } = chatLog;
  const { mateSays } = speech;
  const { finnVerdict, takeOverFromFinn } = floor;
  const { helperSeq, setHelperActive, confused } = answers;
  const { openQuestions, closestTo, runDetour, endDetour } = bank;
  const { topicName, troubleText } = mates;
  /** The end of a topic: "How did that section go?", or (outside the study, when the meter is sure: ADAPTIVE_SECTION_CHECK) not */
  function askSectionCheck(from: number, to: number) {
    const topic = topicOf[from] ?? 0;
    // In the study the check was always asked, so the meter's own call was for outside it only. With the check hidden
    // (SELF_CHECK), the study's adaptive lesson goes by the meter too: a topic it reads as confusing gets the offer.
    // (was: with the check hidden, nobody in the study was ever offered "another way" at a topic's end)
    const studyByMeter = !!study && !SELF_CHECK && !isStatic;
    // (static: never the meter's call, no offer and no "smooth sailing" line, outside the study too. Was: ?mode=static
    // offered "That part looked a little tricky. Want me to show it a different way?" after a struggle, seen in a test run)
    // (calm mode: straight on, no question at the end of a topic)
    if (ADAPTIVE_SECTION_CHECK && !isStatic && !calmRef.current && (!study || studyByMeter)) {
      const t = meter.current.topic(topic);
      const confusion = (Object.entries(t.signals) as [keyof typeof SIGNALS, number][]).some(([k, n]) => n > 0 && SIGNALS[k].points > 0);
      const good = (t.signals.solved ?? 0) + (t.signals.finn_caught ?? 0) > 0;
      if (t.level === 'confused') {
        // clearly confusing: straight to the offer (the same one "Lost me" gets, its leftover question after)
        checked.current.add(from);
        tracking.track('tutor_decision', { action: 'section_check_skipped', why: 'confused', ...meterNow(topic) });
        setReplayOffer({ to, from, mood: 'confused', rating: 'lost' });
        cuesRef.current?.play({ text: REPLAY_ASK_SKIPPED });
        return;
      }
      if (!studyByMeter && t.score === 0 && good && !confusion) {
        // clearly fine: a quick word, and on (no signs at all isn't "fine": a quiet learner is still asked)
        checked.current.add(from);
        tracking.track('tutor_decision', { action: 'section_check_skipped', why: 'clear', ...meterNow(topic) });
        cuesRef.current?.play({ text: SMOOTH_LINE }).then(() => { if (playerRef.current.slideIndex === from) playerRef.current.goToSlide(to); });
        return;
      }
    }
    // (hidden: 28 of the first participants' 29 answers were "Got it", from people who then missed the quiz too)
    if (!SELF_CHECK || calmRef.current) {
      checked.current.add(from);
      tracking.track('tutor_decision', { action: 'section_check_skipped', why: 'off' });
      playerRef.current.goToSlide(to);
      return;
    }
    setSelfCheck({ from, to });
    cuesRef.current?.play('cue_selfCheck');
  }
  // Leaving the slide (the ⏩/⏮ buttons, keys) during Finn's turn or an answer: it's over, so
  // nobody talks over the new slide (was: the answer went on while the next slide played)
  const { cancel: cancelAnswer } = tutor;
  useEffect(() => {
    if (finnBusy.current) { finnVerdict(null, 'button'); takeOverFromFinn(); cuesRef.current.stop(); }
    midResume.current = false;   // (a classmate's mid-topic answer was for the slide they left)
    if (tutorBusyRef.current) cancelAnswer();
    // Answer slides (a classmate's question, the learner's) end too: was, they went on talking over the new slide
    if (detourBusy.current || variantNow.current?.variant === 'answer') {
      helperSeq.current++;
      setHelperActive(null);
      setVariant(null);
      setClassmateSaying(null);
      cuesRef.current.stop();
    }
  }, [player.slideIndex, finnVerdict, takeOverFromFinn, cancelAnswer, cuesRef, detourBusy, finnBusy, helperSeq, midResume, setClassmateSaying, setHelperActive, setVariant, tutorBusyRef, variantNow]);
  // "Another way to see it" (a helper, or another kind of view): how long they stayed on it. Long enough to have used it:
  // the topic counts as a hard one (the classmates' question at its end clears it up). Each time is recorded for the study
  const helperOpen = useRef<{ at: number; slide: number } | null>(null);
  const closedByLearner = useRef(false);   // the "back to the lesson" button (else it finished by itself: watched to the end)
  useEffect(() => {
    const another = !!variant && variant.variant !== 'answer' && variant.variant !== 'board';
    if (another && !helperOpen.current) helperOpen.current = { at: Date.now(), slide: playerRef.current.slideIndex };
    else if (!another && helperOpen.current) {
      const { at, slide } = helperOpen.current;
      helperOpen.current = null;
      const ms = Date.now() - at;
      // watched to the end, or stayed a while before going back
      const used = !closedByLearner.current || ms >= HELPER_USED_MS;
      closedByLearner.current = false;
      tracking.track('tutor_decision', { action: used ? 'helper_used' : 'helper_left_quickly', ms, slide: deck.slides[slide]?.id });
      feel(used ? 'helper_watched' : 'helper_left', { slide, box: null });
      if (used) {
        helperUsed.current.add(topicOf[slide] ?? 0);
        noteStruggle(deck.slides[slide]?.elements.map(shownWords).join(' '), false);
      }
    }
  }, [variant, tracking, deck, topicOf, noteStruggle, feel, helperUsed, playerRef]);
  // "How did that section go?" is up: nobody is still talking (an answer, answer slides) under it
  useEffect(() => {
    if (!selfCheck) return;
    if (tutorBusyRef.current) cancelAnswer();
    if (detourBusy.current || variantNow.current?.variant === 'answer') { helperSeq.current++; setHelperActive(null); setVariant(null); setClassmateSaying(null); }
  }, [selfCheck, cancelAnswer, detourBusy, helperSeq, setClassmateSaying, setHelperActive, setVariant, tutorBusyRef, variantNow]);

  /** "Kind of" / "Lost me" on a topic: a classmate asks its leftover question closest to what was hard (its answer slide), once */
  const lostQuestion = useCallback(async (from: number) => {
    const topic = topicOf[from] ?? 0;
    if (!classmateOnRef.current || carried.current.has(topic)) return;
    const open = openQuestions(topicName(topic));
    if (!open.length) return;
    carried.current.add(topic);
    const ranked = await closestTo(troubleText(topic, slideText(from)), open);
    const q = ranked.find((x) => x.asker !== 'leo') ?? ranked[0];
    if (!q || playerRef.current.slideIndex !== from) return;
    mateTalkAt.current = Date.now();
    classmateWho.current.push(q.asker);
    tracking.track('tutor_decision', { action: 'classmate_lost', question: q.q.slice(0, 300), who: q.asker, byMeter: false, ...meterNow(topic) }, { classmate_turns: 1 });
    if (!(await mateSays(q.asker, q.q)) || playerRef.current.slideIndex !== from) return;
    if (await runDetour([{ q, ask: false }])) await endDetour();
  }, [topicOf, openQuestions, topicName, closestTo, slideText, tracking, mateSays, runDetour, endDetour, troubleText, meterNow, carried, classmateOnRef, classmateWho, mateTalkAt, playerRef]);

  /** The self-check answer: noted for the topic; "lost me" gets another way to see it first. */
  const answerSelfCheck = useCallback((rating: SelfCheckRating, inChat = false) => {
    const sc = selfCheck;
    if (!sc) return;
    if (!inChat) addLine('you', t(SELF_CHECK_SAID[rating]));
    tracking.track('self_check', { rating }, { self_check: rating });
    feel(rating === 'got' ? 'check_got' : rating === 'kind' ? 'check_kind' : 'check_lost', { slide: sc.from, box: null });
    checked.current.add(sc.from);
    if (rating === 'lost' || rating === 'kind') shaky.current.add(topicOf[sc.from] ?? 0);   // (the next topic: its classmates go gently, and bring this one's leftover question up)
    setSelfCheck(null);
    cues.stop();
    // (static: asked for the results only; on to the next part whatever the answer)
    if (isStatic) { playerRef.current.goToSlide(sc.to); return; }
    // 'kind of' and 'lost me': the professor offers another way to see it first ('lost me' the
    // gentler, remedial kind). Was: shown straight away, even to a learner who was only a bit unsure
    if (rating === 'lost' || rating === 'kind') {
      setReplayOffer({ to: sc.to, from: sc.from, mood: rating === 'lost' ? 'frustrated' : 'confused', rating });
      cues.play({ text: rating === 'lost' ? REPLAY_ASK_LOST : REPLAY_ASK_KIND });
    } else if (OFFER_AFTER_GOT && meter.current.topic(topicOf[sc.from] ?? 0).level === 'confused') {
      // "Got it", but the topic was confusing (with "Got it" counted): the offer anyway
      tracking.track('tutor_decision', { action: 'replay_offer_got', byMeter: true, ...meterNow(topicOf[sc.from] ?? 0) });
      setReplayOffer({ to: sc.to, from: sc.from, mood: 'confused', rating });
      cues.play({ text: REPLAY_ASK_GOT });
    } else playerRef.current.goToSlide(sc.to);
  }, [selfCheck, tracking, cues, addLine, feel, topicOf, meterNow, checked, meter, playerRef, setSelfCheck, shaky]);

  // "Want to see that part a different way?" after "kind of" / "lost me": a button, or said / typed
  const [replayOffer, setReplayOffer] = useState<{ to: number; from: number; mood: 'confused' | 'frustrated'; rating: SelfCheckRating } | null>(null);
  const answerReplay = useCallback((yes: boolean, how: 'button' | 'said') => {
    const offer = replayOffer;
    if (!offer) return;
    tracking.track('tutor_decision', { action: 'replay_offer', rating: offer.rating, answer: yes ? 'yes' : 'no', how });
    if (how === 'button') addLine('you', yes ? 'Yes, show me' : 'No, keep going');
    setReplayOffer(null);
    cues.stop();
    // then (another way to see it, or not) a classmate asks the topic's leftover question closest to what was hard, before
    // moving on: about this topic, here (was: in the middle of the next topic, where it didn't fit the slide)
    // (after "Got it": no leftover question, they said they got it)
    const leftover = () => (offer.rating === 'got' ? Promise.resolve() : lostQuestion(offer.from));
    const next = () => { void leftover().then(() => { if (playerRef.current.slideIndex === offer.from) playerRef.current.goToSlide(offer.to); }); };
    if (yes) confused(next, offer.mood, false);   // (the section check counted it)
    else next();
  }, [replayOffer, tracking, cues, confused, addLine, lostQuestion, playerRef]);
  // Moved on without answering (Next, a slide picked): the offer was for the slide they left. Was: it stayed up over every
  // slide after, seen in a test run
  useEffect(() => {
    if (replayOffer && player.slideIndex !== replayOffer.from) setReplayOffer(null);
  }, [player.slideIndex, replayOffer]);

  return { askSectionCheck, cancelAnswer, closedByLearner, answerSelfCheck, replayOffer, setReplayOffer, answerReplay };
}
export type SectionCheck = ReturnType<typeof useSectionCheck>;
