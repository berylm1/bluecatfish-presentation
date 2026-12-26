'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { spokenText, activityReady } from '@/lib/canvas/queue';
import type { Pointer, ActivityElement } from '@/lib/canvas/types';
import { learnerHeaders } from '@/lib/learnerSession';
import type { ActivityMistake, FinnEvent } from '@/components/canvas/Activity';
import { stuckMistake } from '@/lib/canvas/stuck';
import { answerBasis } from '@/lib/canvas/aiFields';
import { activePointer } from '@/lib/canvas/laser';
import { traceStops } from '@/lib/canvas/trace';
import type { Tracing } from '@/components/canvas/LaserTrace';
import { TALK_RULES, WORKED_EXAMPLES, WORKED_MAX } from '@/lib/settings';
import { featureOn } from '@/lib/canvas/profile';
import { t } from '@/lib/uiText';
import { SHOWN_LINE, goodCatch, NICE_TRY, TAKE_ANOTHER_LOOK, finnHandsOnLine, SKIP_LINE, THINK_LINE, THINK_LINE_INVITE, TAKE_ANOTHER_LOOK_INVITE } from '@/lib/lesson/lines';
import { STEP_IN_AFTER, STEP_IN_MAX, MORPH_BACK_MS, SKIP_LOOK_MS } from '@/lib/lesson/timings';
import type { Lesson } from '@/components/lesson/hooks/useLessonSetup';
import type { Memory } from '@/components/lesson/hooks/useLessonMemory';
import type { Screen } from '@/components/lesson/hooks/useLessonSettings';
import type { Playback } from '@/components/lesson/hooks/usePlayback';
import type { Confusion } from '@/components/lesson/hooks/useConfusion';
import type { ChatLog } from '@/components/lesson/hooks/useChatLog';
import type { Speaking } from '@/components/lesson/hooks/useSpeaking';
import { useHintLadder } from '@/components/lesson/hooks/useHintLadder';
import type { Answers } from '@/components/lesson/hooks/useAnswers';

/**
 * Hands-on boxes in the lesson (the boxes themselves: components/canvas/Activity.tsx): Finn's go, mistakes and the
 * professor stepping in, finishing or skipping one, worked examples. Also the laser pointer.
 */
export function useHandsOn({ lesson, now, screen, play, conf, chatLog, speech, answers }: { lesson: Lesson; now: Memory; screen: Screen; play: Playback; conf: Confusion; chatLog: ChatLog; speech: Speaking; answers: Answers }) {
  const { deck, learnerName, isStatic, study, profile, topicOf, slideText, betterTalk, laserTracing } = lesson;
  const {
    yourTurn, yourTurnRef, setActivityHint, finnMoves, setClassmateSaying, setFinnMoves, finnPlans, activitiesDone, activitiesSolved, answersShown,
    turnStarted, meter, setYourTurn, activitiesRevealed,
  } = now;
  const { classmateOnRef, calm } = screen;
  const { cues, variant, player, preloadCue, tracking, playerRef, cuesRef, tutor, setVariant, playCue, practiceHold } = play;
  const { noteStruggle, feel, meterNow } = conf;
  const { tutorBusyRef } = chatLog;
  const { slideContext, queueLine } = speech;
  const { helperActive, fetchBoard, variantMode } = answers;
  const ladder = useHintLadder({ lesson, now, play, conf, speech });
  const [settledTick, setSettledTick] = useState(0);   // bumped when a box is done or skipped (redraws it without its hand)
  const [activityGuides, setActivityGuides] = useState<Record<string, string>>({});   // the item the professor is explaining, by box

  // The laser pointer: while a clip plays, the mark whose phrase is being said
  // (on the lesson's slides, and on a helper while its boxes are narrated)
  const [laser, setLaser] = useState<{ elementId: string; pointer: Pointer } | null>(null);
  const [tracing, setTracing] = useState<Tracing | null>(null);
  const laserFollow = !laserTracing ? undefined : calm ? 'still' as const : 'move' as const;   // (a mark with a line drawn for it)
  const { getAudio: getCueAudio } = cues;
  useEffect(() => {
    const onHelper = !!variant?.slide && !!helperActive;
    const el = onHelper
      ? variant!.slide!.elements.find((e) => e.id === helperActive)
      : player.activeId && !variant ? deck.slides[player.slideIndex]?.elements.find((e) => e.id === player.activeId) : null;
    const live = onHelper || (player.status === 'playing' && player.mode === 'normal' && !player.plainWords);
    // On a drawing without marks of its own: the laser follows its lines and shapes as their parts are named (LASER_TRACING)
    const stops = live && laserTracing && el && !el.pointers?.length ? traceStops(el, spokenText(el)) : [];
    setTracing(el && stops.length ? { elementId: el.id, stops, getAudio: onHelper ? getCueAudio : player.getAudio, still: calm } : null);
    if (!live || !el?.pointers?.length) { setLaser(null); return; }
    const t = setInterval(() => {
      const audio = onHelper ? getCueAudio() : player.getAudio();
      const p = audio && !audio.paused ? activePointer(el, spokenText(el), audio.currentTime, audio.duration) : null;
      setLaser((cur) => (p ? (cur?.pointer === p && cur.elementId === el.id ? cur : { elementId: el.id, pointer: p }) : null));
    }, 120);
    return () => clearInterval(t);
  }, [player.status, player.mode, player.plainWords, player.activeId, player.slideIndex, player.getAudio, deck, variant, helperActive, getCueAudio, laserTracing, calm]);

  /* ------------------------------------------------ hands-on boxes */
  const praise = learnerName.trim() ? t('Nice work, {name}!', { name: learnerName.trim() }) : t('Nice work!');
  useEffect(() => { if (yourTurn) { preloadCue(praise); preloadCue(SHOWN_LINE); } }, [yourTurn, praise, preloadCue]);   // ready the moment they finish
  const { track } = tracking;   // stable (the tracking object itself is new every render)
  const onBox = (id: string) => playerRef.current.activeId === id;   // still on that hands-on box

  // Mistakes steer the box: the same item wrong twice → the professor explains why it goes where it does,
  // the hand shows that item, and it counts as a struggle for the topic (recap, tutor, editor stats)
  const mistakeCounts = useRef(new Map<string, number>());   // `${box}|${item}` → wrong moves
  const steppedIn = useRef(new Map<string, Set<string>>());  // box → items already explained
  const onActivityMistake = useCallback((id: string, m: ActivityMistake) => {
    // (question and chosen: what was asked and what they answered, each whole, for the editor's "what learners answered")
    track('tutor_decision', { action: 'activity_wrong', item: m.label.slice(0, 80), question: m.item.slice(0, 120), chosen: m.chosen.slice(0, 60) });
    boxMistakes.current.set(id, [...(boxMistakes.current.get(id) ?? []), m].slice(-50));
    noteStruggle(`${m.item} (goes with ${m.correct})`);
    const key = `${id}|${m.item}`;
    const n = (mistakeCounts.current.get(key) ?? 0) + 1;
    mistakeCounts.current.set(key, n);
    feel(n >= 2 ? 'wrong_again' : 'wrong_move', { box: id, same: m.item });
    if (isStatic) return;   // (static: the box's own right and wrong only; the professor doesn't step in)
    if (ladder.on) { ladder.wrong(id, m); return; }   // (a small hint, a bigger one, then explained: useHintLadder)
    const done = steppedIn.current.get(id) ?? new Set<string>();
    if (n < STEP_IN_AFTER || done.has(m.item) || done.size >= STEP_IN_MAX || yourTurnRef.current !== id || tutorBusyRef.current) return;
    done.add(m.item);
    steppedIn.current.set(id, done);
    const box = deck.slides[playerRef.current.slideIndex]?.elements.find((e) => e.id === id);
    const order = box?.type === 'activity' && box.kind === 'order';
    track('tutor_decision', { action: 'activity_help', item: m.item.slice(0, 80) }, { confusion_marks: 1 });
    feel('stepped_in', { box: id, same: m.item });
    setActivityGuides((g) => ({ ...g, [id]: order ? m.correct : m.item }));
    setActivityHint((h) => h + 1);
    cuesRef.current.stop();   // (a line still going, like Finn's)
    stepInFor.current = id;
    tutor.ask(order ? `${m.item} first? (${n} tries)` : `${m.item} → ${m.chosen}? (${n} tries)`,
      slideContext() + (order
        ? `\nThe learner is doing the hands-on activity and has tapped "${m.item}" too early ${n} times; what comes next is "${m.correct}". They're stuck, so this time it's fine to say it: in 1-2 short, kind sentences, explain why "${m.correct}" has to happen before "${m.item}". No question at the end.`
        : `\nThe learner is doing the hands-on activity and has put "${m.item}" in "${m.chosen}" ${n} times; it belongs in "${m.correct}". They're stuck, so this time it's fine to say where it goes: in 1-2 short, kind sentences, explain WHY "${m.item}" belongs in "${m.correct}" (the reason, from the lesson). No question at the end.`),
      { asker: 'Hands-on', remember: `(The learner kept getting "${m.item}" wrong in the hands-on activity; the professor explained it.)` })
      .finally(() => { if (stepInFor.current === id) stepInFor.current = null; });
  }, [track, deck, tutor, slideContext, noteStruggle, feel, cuesRef, playerRef, setActivityHint, tutorBusyRef, yourTurnRef]);
  /** The top of the hint ladder: the professor explains the item. false: not now (busy, or enough explained on this box) */
  ladder.explainRef.current = (id, at, chosen, tries) => {
    const done = steppedIn.current.get(id) ?? new Set<string>();
    if (done.has(at.item) || done.size >= STEP_IN_MAX || yourTurnRef.current !== id || tutorBusyRef.current) return false;
    done.add(at.item);
    steppedIn.current.set(id, done);
    const box = deck.slides[playerRef.current.slideIndex]?.elements.find((e) => e.id === id);
    const kind = box?.type === 'activity' ? box.kind : 'sort';
    const right = at.correct.split('|')[0].trim();
    track('tutor_decision', { action: 'activity_help', item: at.item.slice(0, 80) }, { confusion_marks: 1 });
    feel('stepped_in', { box: id, same: at.item });
    setActivityGuides((g) => ({ ...g, [id]: at.item }));
    setActivityHint((h) => h + 1);
    cuesRef.current.stop();
    stepInFor.current = id;
    const what = kind === 'order' ? `what comes next. It is "${at.item}": explain why it has to happen now`
      : kind === 'answer' || kind === 'blank' ? `"${at.item}". The answer is "${right}": say it, and explain how to get there`
        : kind === 'cards' ? `the card "${at.item}". Its back says "${right}": say it, and explain it`
          : `"${at.item}". It goes with "${right}": say so, and explain WHY`;
    void tutor.ask(`${kind === 'order' ? 'What comes next' : at.item.replace(/\?+$/, '')}? (stuck, ${tries} times)`,
      slideContext() + `\nThe learner is doing the hands-on activity, has had two hints and is still stuck on ${what}` +
        `${chosen && chosen !== at.item ? ` (they tried "${chosen}")` : ''}. This time it's fine to give it away: 1-2 short, kind sentences. Then invite them to finish it. No question at the end.`,
      { asker: 'Hands-on', remember: `(The learner was stuck on "${at.item}" in the hands-on activity; after two hints the professor explained it.)` })
      .finally(() => { if (stepInFor.current === id) stepInFor.current = null; });
    return true;
  };
  const stepInFor = useRef<string | null>(null);   // the box the professor is explaining right now (after repeated mistakes)

  // Worked examples (WORKED_EXAMPLES): a box the learner was really stuck on gets one, once it's done
  const boxMistakes = useRef(new Map<string, ActivityMistake[]>());   // box → its wrong moves, in order
  const workedDone = useRef(new Set<string>());
  /** The mistake to walk through, if the learner was really stuck on the box (never for one slip), else null */
  const stuckOn = useCallback((id: string): ActivityMistake | null => stuckMistake(boxMistakes.current.get(id) ?? [], ladder.on ? 4 : 3), [ladder.on]);
  /** The professor walks through it, step by step, on a board drawn for it; resolves when it's over (or cut short) */
  const workedExample = useCallback(async (id: string, m: ActivityMistake) => {
    if (!WORKED_EXAMPLES || isStatic || study || !featureOn(profile, 'workedExamples', deck.lessonId)) return;
    if (workedDone.current.has(id) || workedDone.current.size >= WORKED_MAX) return;
    workedDone.current.add(id);
    const i = playerRef.current.slideIndex;
    const box = deck.slides[i]?.elements.find((e) => e.id === id);
    const order = box?.type === 'activity' && box.kind === 'order';
    const mistakes = boxMistakes.current.get(id)?.length ?? 0;
    track('tutor_decision', { action: 'worked_example', item: m.item.slice(0, 80), mistakes, ...meterNow(topicOf[i] ?? 0) });
    const what = order
      ? `"${m.item}" (they tapped it too early; what comes next is "${m.correct}")`
      : `"${m.item}" (they answered "${m.chosen}"; the right answer is "${m.correct}")`;
    // the board: drawn for this one item (not shown if it's too slow)
    let answering = true;
    fetchBoard(order ? `Step by step: why "${m.correct}" comes before "${m.item}"` : `Step by step: why "${m.item}" goes with "${m.correct}", not "${m.chosen}"`,
      deck.slides[i]?.topic ?? '', slideText(i)).then((board) => {
      if (!board || !answering) return;
      variantMode.current = 'answer';
      setVariant({ title: '', body: '', narration: '', variant: 'board', slide: { ...board, id: `${deck.slides[i].id}~worked`, background: deck.slides[i].background } });
    });
    await tutor.ask(`${m.item}: a worked example`, slideContext() +
      `\nThe learner found the hands-on activity on this slide really hard (${mistakes} mistakes) and has just finished it. Walk them through ONE ` +
      `worked example, the item they got wrong most: ${what}. Step by step, in 3 or 4 short sentences: what to look at first, how that ` +
      `${order ? 'shows what has to happen before it' : `rules out "${m.chosen}"`}, and why the right answer is right. Kind and encouraging, never "wrong". ` +
      'End with a one-line tip they can use for the others. No question at the end.',
      { asker: 'Hands-on' });
    answering = false;
    if (variantMode.current === 'answer') { setVariant(null); await new Promise((r) => setTimeout(r, MORPH_BACK_MS)); }
  }, [isStatic, study, profile, deck, track, meterNow, topicOf, fetchBoard, slideText, tutor, slideContext, playerRef, setVariant, variantMode]);

  // Finn's go in a hands-on box: he says what he did; the professor reacts when the learner sorts it out
  const finnMovesRef = useRef(finnMoves);
  finnMovesRef.current = finnMoves;
  const finnSpoken = useRef(new Set<number>());   // moves already spoken (a box drawn again re-applies its move silently)
  const onFinn = useCallback((id: string, e: FinnEvent) => {
    const name = learnerName.trim();
    if (e.type === 'applied') {
      const nonce = finnMovesRef.current[id]?.nonce;
      if (nonce === undefined || finnSpoken.current.has(nonce)) return;
      finnSpoken.current.add(nonce);
      track('tutor_decision', { action: 'activity_finn', item: e.item.slice(0, 80) });
      // the professor's replies, ready for when the learner gets to it
      if (e.correct) cuesRef.current.preload(goodCatch(e.item, e.correct, name));
      cuesRef.current.preload(e.guess ? NICE_TRY : betterTalk && TALK_RULES ? TAKE_ANOTHER_LOOK_INVITE : TAKE_ANOTHER_LOOK);
      queueLine(async () => {
        if (!onBox(id)) return;
        setClassmateSaying('finn');
        await cuesRef.current.play({ text: finnHandsOnLine(e), who: 'finn' });
        setClassmateSaying(null);
      });
    } else if (e.type === 'fixed') {
      track('tutor_decision', { action: 'activity_finn_caught', item: e.item.slice(0, 80) });
      queueLine(() => (onBox(id) ? cuesRef.current.play({ text: goodCatch(e.item, e.group, name) }) : undefined));
    } else if (e.type === 'revealed') {
      queueLine(() => (onBox(id) ? cuesRef.current.play({ text: NICE_TRY }) : undefined));
    } else if (e.type === 'stuck') {
      if (isStatic) return;   // (static: no hints)
      feel('hint', { box: id });
      setActivityHint((h) => h + 1);
      queueLine(() => (onBox(id) ? cuesRef.current.play({ text: betterTalk && TALK_RULES ? TAKE_ANOTHER_LOOK_INVITE : TAKE_ANOTHER_LOOK }) : undefined));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [learnerName, track, queueLine, feel]);
  useEffect(() => {
    const s = deck.slides[player.slideIndex];
    const boxes = (s?.elements ?? []).filter((e): e is ActivityElement => e.type === 'activity' && activityReady(e));
    if (!boxes.length) return;
    preloadCue(praise);   // (a box can be finished before its turn: the praise is ready then too)
    // a fresh visit: no move from last time, no guide, mistakes counted again
    setFinnMoves((m) => { const n = { ...m }; for (const b of boxes) delete n[b.id]; return n; });
    setActivityGuides((g) => { const n = { ...g }; for (const b of boxes) delete n[b.id]; return n; });
    ladder.forget(boxes.map((b) => b.id));
    for (const b of boxes) {
      finnPlans.current.delete(b.id);
      steppedIn.current.delete(b.id);
      boxMistakes.current.delete(b.id);
      for (const k of [...mistakeCounts.current.keys()]) if (k.startsWith(`${b.id}|`)) mistakeCounts.current.delete(k);
      if (!classmateOnRef.current) continue;
      // Finn plays against the answer key: not on a box whose key the knowledge base didn't back up
      // (or that changed since it was checked). Older lessons, never checked, he still plays.
      if (b.answerCheck && (!b.answerCheck.ok || b.answerCheck.from !== answerBasis(b))) continue;
      const items = b.items ?? [];
      const pick = Math.floor(Math.random() * items.length);
      if (b.kind === 'sort' && items.length >= 3 && (b.groups?.length ?? 0) >= 2) {
        const groups = b.groups!;
        const right = items[pick].group ?? 0;
        const group = (right + 1 + Math.floor(Math.random() * (groups.length - 1))) % groups.length;
        finnPlans.current.set(b.id, { item: pick, group });
        cuesRef.current.preload(finnHandsOnLine({ item: items[pick].text, group: groups[group] }), 'finn');
      } else if (b.kind === 'cards' && items.length >= 2 && items[pick].back) {
        fetch('/api/classmate', {
          method: 'POST', headers: learnerHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({ guess: { front: items[pick].text, back: items[pick].back } }), signal: AbortSignal.timeout(8000),
        }).then((r) => (r.ok ? r.json() : null)).then((d) => {
          if (!d?.guess) return;
          finnPlans.current.set(b.id, { item: pick, guess: d.guess });
          cuesRef.current.preload(finnHandsOnLine({ item: items[pick].text, guess: d.guess }), 'finn');
        }).catch(() => {});
      }
    }
  }, [player.slideIndex, deck, classmateOnRef, cuesRef, finnPlans, setFinnMoves]);

  const onActivityDone = useCallback((id: string, shown?: boolean) => {
    // Solved while the professor explains the item they kept getting wrong: the explanation stops (they've got
    // it), so it doesn't carry on over the praise and what comes next (was: the two overlapped)
    if (stepInFor.current === id) { stepInFor.current = null; tutor.cancel(); }
    ladder.steppedPast(id);
    activitiesDone.current.add(id);
    activitiesSolved.current.add(id);
    // (finished with an answer given away, "Show me": not one they solved themselves on the end screen.
    // Was: "You solved 4 hands-on activities yourself" after every answer was shown, seen in a test run)
    if (shown) answersShown.current.add(id);
    setSettledTick((n) => n + 1);
    const began = turnStarted.current.get(id);
    turnStarted.current.delete(id);
    track('tutor_decision', { action: 'activity_done', ...(began ? { seconds: Math.round((Date.now() - began) / 1000) } : {}) });
    // solved on the first try (no wrong move, hint or "I'm lost" at it): a good sign
    const i = playerRef.current.slideIndex;
    if (!meter.current.point({ topic: topicOf[i] ?? 0, slide: i, box: id })?.total) feel('solved', { box: id });
    if (yourTurnRef.current !== id) {
      // Done before its turn (while the professor says what to do, or before he gets to it): no sitting
      // through instructions they no longer need. He stops, the praise, then on past the box.
      // (was: the lesson just carried on, and the learner waited out the explanation)
      const p = playerRef.current;
      const at = p.clipOf(id);
      if (at < 0 || at < p.clipIndex || p.status === 'finished') return;   // (its turn has been and gone)
      track('tutor_decision', { action: 'activity_done_early' });
      p.hold();
      cuesRef.current.stop();
      const slide = p.slideIndex;
      (isStatic ? Promise.resolve() : queueLine(() => playCue({ text: shown ? SHOWN_LINE : praise }))).then(() => { if (playerRef.current.slideIndex === slide && !practiceHold.current) playerRef.current.skipPast(id); });   // (static: no praise)
      return;
    }
    setYourTurn(null);
    // after the professor (an explanation, a reply to Finn) has finished, not over them; really stuck on it: a worked example first
    const stuck = isStatic ? null : stuckOn(id);
    (isStatic ? Promise.resolve() : queueLine(() => playCue({ text: shown ? SHOWN_LINE : praise })))
      .then(() => (stuck && playerRef.current.activeId === id ? workedExample(id, stuck) : undefined))
      .then(() => { if (playerRef.current.activeId === id && !practiceHold.current) playerRef.current.nextClip(); });
  }, [track, playCue, praise, queueLine, tutor, topicOf, feel, stuckOn, workedExample, activitiesDone, activitiesSolved, answersShown, cuesRef, meter, playerRef, practiceHold, setYourTurn, turnStarted, yourTurnRef]);
  /** Skip: the box fills in its answers (so the learner still sees how it goes), a word from the professor, then on. */
  const skipActivity = () => {
    const id = yourTurnRef.current;
    if (!id) return;
    tracking.track('tutor_decision', { action: 'activity_skip' });   // a skip, not a solve (learner stats)
    feel('skip', { box: id });
    activitiesDone.current.add(id);
    activitiesSolved.current.add(id);
    activitiesRevealed.current.add(id);
    setSettledTick((n) => n + 1);
    setYourTurn(null);
    cuesRef.current.stop();   // Finn (or a reply) mid-line: not over what comes next
    // a moment to look at the answers while it's said, then the lesson goes on (if still on that box)
    // (skipped after being really stuck on it: a worked example before the lesson goes on)
    const stuck = isStatic ? null : stuckOn(id);
    (isStatic ? Promise.resolve() : queueLine(() => playCue({ text: SKIP_LINE }))).then(() => new Promise((r) => setTimeout(r, SKIP_LOOK_MS)))
      .then(() => (stuck && playerRef.current.activeId === id ? workedExample(id, stuck) : undefined))
      .then(() => { if (playerRef.current.activeId === id && !practiceHold.current) playerRef.current.nextClip(); });
  };
  // Cards: the box waits a moment for a guess (Activity.tsx); said once, unless the instructions already ask for a guess
  useEffect(() => {
    if (!yourTurn) return;
    const el = deck.slides[player.slideIndex]?.elements.find((e) => e.id === yourTurn);
    if (el?.type !== 'activity' || el.kind !== 'cards' || /\bguess/i.test(spokenText(el))) return;
    queueLine(() => (yourTurnRef.current === yourTurn ? playCue({ text: betterTalk && TALK_RULES ? THINK_LINE_INVITE : THINK_LINE }) : undefined));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [yourTurn]);
  // Back on a hands-on slide (going back, or starting over): the lesson waits for it again
  useEffect(() => {
    for (const e of deck.slides[player.slideIndex]?.elements ?? []) {
      if (e.type === 'activity') { activitiesDone.current.delete(e.id); activitiesSolved.current.delete(e.id); activitiesRevealed.current.delete(e.id); answersShown.current.delete(e.id); }
    }
  }, [player.slideIndex, deck, activitiesDone, activitiesRevealed, activitiesSolved, answersShown]);
  // Moved on some other way (a command, a jump): no longer their turn
  useEffect(() => {
    if (yourTurn && player.activeId !== yourTurn) { setYourTurn(null); cuesRef.current.stop(); }   // (and Finn's hands-on line, if still going)
  }, [yourTurn, player.activeId, player.slideIndex, cuesRef, setYourTurn]);

  return { settledTick, activityGuides, laser, tracing, laserFollow, mistakeCounts, steppedIn, onActivityMistake, finnSpoken, onFinn, onActivityDone, skipActivity, ladder };
}
export type HandsOn = ReturnType<typeof useHandsOn>;
