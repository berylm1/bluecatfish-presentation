'use client';

import { useState, useRef, useEffect } from 'react';
import { learnerHeaders } from '@/lib/learnerSession';
import { CLASSMATE_NAME } from '@/lib/voice';
import { CLASSMATES, type ClassmateId } from '@/lib/classmates';
import { DISCUSSION, LIVE_CLASSMATES, DISCUSS_MAX, FINN_REMEMBERS, ROOM_WAIT_MS, FINN_WAIT_MS, MORPH_HELPERS } from '@/lib/settings';
import { t } from '@/lib/uiText';
import { pickOne, FINN_OWN_UP, ROOM_REACT, ROOM_TO_ANSWER, FINN_ASK, FINN_CAUGHT_RIGHT, FINN_THANKS, FINN_OOPS } from '@/lib/lesson/lines';
import type { FinnKind } from '@/lib/lesson/types';
import { FINN_FOLLOWUPS } from '@/lib/lesson/timings';
import { finnVerdictKind } from '@/lib/lesson/heard';
import { judgeFinn } from '@/lib/lesson/ask';
import type { Lesson } from '@/components/lesson/hooks/useLessonSetup';
import type { Memory } from '@/components/lesson/hooks/useLessonMemory';
import type { Screen } from '@/components/lesson/hooks/useLessonSettings';
import type { Playback } from '@/components/lesson/hooks/usePlayback';
import type { Confusion } from '@/components/lesson/hooks/useConfusion';
import type { ChatLog } from '@/components/lesson/hooks/useChatLog';
import type { Speaking } from '@/components/lesson/hooks/useSpeaking';
import type { Answers } from '@/components/lesson/hooks/useAnswers';
import type { QuestionBank } from '@/components/lesson/hooks/useQuestionBank';
import type { Classmates } from '@/components/lesson/hooks/useClassmates';
import type { ExplainToFinn } from '@/components/lesson/hooks/useExplainToFinn';
import type { SectionCheck } from '@/components/lesson/hooks/useSectionCheck';

/**
 * What happens when a topic ends: Explain it to Finn, a classmate's question, the class discussion, or Finn's mix-up to
 * catch (and the back-and-forth after it), then the section check.
 */
export function useTopicEnd({ lesson, now, screen, play, conf, chatLog, speech, answers, bank, mates, explain, section }: { lesson: Lesson; now: Memory; screen: Screen; play: Playback; conf: Confusion; chatLog: ChatLog; speech: Speaking; answers: Answers; bank: QuestionBank; mates: Classmates; explain: ExplainToFinn; section: SectionCheck }) {
  const { topicOf, learnerName } = lesson;
  const {
    topicEndRef, finnTurn, classmateTopics, finnBusy, lastMixUp, classmateWho, mateTalkAt, setClassmateSaying, finnCheck, setFinnWaiting,
    resumeAfterTurn, micRef, setFinnReply, finnHow, finnResults, patient } = now;
  const { classmateOnRef, interruptOn } = screen;
  const { player, selfCheckRef, tracking, cues, cuesRef, tutor, playerRef } = play;
  const { meterNow, feel } = conf;
  const { waitingOn } = chatLog;
  const { headsUp, mateSays, slideContext } = speech;
  const { answer, helperFor, presentVariant } = answers;
  const { bankAsked, runDetour, endDetour } = bank;
  const { classmateTurn, endsCounted, endsSinceTurn, finnLine, finnReady, classmateAsked, ownUp } = mates;
  const { explainIdeaFor, explainTurn } = explain;
  const { askSectionCheck } = section;
  // The discussion room (DISCUSSION): who asked, their question, whose turn it is, and what the learner said
  const [room, setRoom] = useState<{ asker: ClassmateId; question: string; stage: 'ask' | 'you' | 'react'; mine?: string } | null>(null);
  const roomCount = useRef(0);
  // (the discussion room never stays up over a lesson that's playing again)
  useEffect(() => { if (room && player.status === 'playing') setRoom(null); }, [room, player.status]);

  topicEndRef.current = async (from: number, to: number) => {
    const topic = topicOf[from];
    const my = ++finnTurn.current;
    // The learner did something else meanwhile ("I'm lost", a question, a command): their turn now, Finn's is over
    const over = () => finnTurn.current !== my;
    // A classmate speaks (once per topic) when the learner's asking and the topic call for it (classmateTurn)
    // Explain it to Finn, when it's due here: it's this topic's classmate turn
    const explain = explainIdeaFor(topic);
    const plan = !explain && classmateOnRef.current && !classmateTopics.current.has(topic) ? classmateTurn(topic) : null;
    if (!endsCounted.current.has(topic)) { endsCounted.current.add(topic); endsSinceTurn.current = plan || explain ? 0 : endsSinceTurn.current + 1; }
    if (explain) await explainTurn(topic, explain, over);
    if (plan) {
      classmateTopics.current.add(topic);
      finnBusy.current = true;
      try {
      let line = await finnLine(topic, plan);
      // (picked while the topic's last slide played, and its question has been asked since: picked again)
      if (line?.bank && bankAsked.current.has(line.bank.id)) {
        finnReady.current.delete(topic);
        line = await finnLine(topic, plan);
      }
      if (line && !selfCheckRef.current && !over()) {
        const q = line.question;
        const mate = CLASSMATES[line.who];
        if (line.truth) lastMixUp.current = classmateWho.current.length;
        classmateWho.current.push(line.who);
        mateTalkAt.current = Date.now();
        classmateAsked.current.push(q);
        tracking.track('tutor_decision', { action: line.truth ? 'classmate_mistake' : 'classmate', question: q.slice(0, 300), who: line.who, why: plan.why, struggling: plan.struggling, byMeter: plan.struggling && !line.truth, ...meterNow(topic) }, { classmate_turns: 1 });
        const name = learnerName.trim();
        const turnTo = name ? t('Hmm. {name}, what do you think? Is {mate} right?', { name, mate: CLASSMATE_NAME }) : t('Hmm. What do you think, is {mate} right?', { mate: CLASSMATE_NAME });
        if (line.truth) cues.preload(turnTo);   // ready by the time Finn finishes
        // (not for a learner who's struggling: they get the answer straight away)
        const discuss = DISCUSSION && LIVE_CLASSMATES && !!line.bank && !line.truth && !plan.struggling && roomCount.current < DISCUSS_MAX;
        // (the discussion: "What do you think, Kai?" is said with the question, as one line. Was a clip of its own: a
        // few words in a classmate's voice came out as an odd noise, heard at the end of the two topics with a discussion)
        const sayQ = discuss ? `${q} ${name ? t('What do you think, {name}?', { name }) : t('What do you think?')}` : q;
        if (discuss) cues.preload(sayQ, line.who);
        await headsUp(line.who);
        if (over()) { setClassmateSaying(null); return; }
        // Finn remembers: at his first turn after the learner caught him (in a later topic), he owns up to it first
        const own = ownUp.current;
        if (FINN_REMEMBERS && line.who === 'finn' && own && !own.used && own.topic !== topic) {
          own.used = true;
          const made = await Promise.race([own.line, new Promise<null>((r) => setTimeout(() => r(null), 1500))]);
          if (over()) { setClassmateSaying(null); return; }   // (the learner took over meanwhile: not over them)
          const text = made ?? pickOne(FINN_OWN_UP);
          tracking.track('tutor_decision', { action: 'finn_owns_up', line: text.slice(0, 200), live: !!made, caughtAt: own.topic });
          setClassmateSaying('finn');
          const ok = await cues.play({ text, who: 'finn' });
          if (!ok || over()) { setClassmateSaying(null); return; }
        }
        if (discuss) setRoom({ asker: line.who, question: q, stage: 'ask' });
        setClassmateSaying(line.who);
        const said = await cues.play({ text: sayQ, who: line.who });
        setClassmateSaying(null);
        if (discuss && !(said && !over())) setRoom(null);
        if (discuss && said && !over()) {
          // The discussion: the classmate turns to the learner, the learner answers (said, typed, or "I'm not sure"),
          // another classmate reacts (never a verdict), then the professor's reviewed answer, below
          roomCount.current++;
          tracking.track('tutor_decision', { action: 'discussion', who: line.who, question: q.slice(0, 200) });
          const done = () => { setRoom(null); };
          setRoom((r) => (r ? { ...r, stage: 'you' } : r));
          const mine = await new Promise<string | null>((resolve) => {
            finnCheck.current = resolve;
            setFinnWaiting('open');
            if (interruptOn) { resumeAfterTurn.current = false; micRef.current.talk(); }   // listen for it too
            // no answer at all: on with the discussion (was nothing: a learner who said nothing held the lesson for good)
            patient(() => {
              if (finnCheck.current !== resolve) return;
              finnCheck.current = null;
              setFinnWaiting(false);
              setFinnReply('');
              finnHow.current = 'button';
              resolve('');
            }, ROOM_WAIT_MS);
          });
          if (mine === null || over()) { done(); return; }   // moved on
          tracking.track('tutor_decision', { action: 'discussion_answer', how: mine ? finnHow.current : 'none', answer: mine.slice(0, 200) });
          setRoom((r) => (r ? { ...r, stage: 'react', mine } : r));
          const other: ClassmateId = line.who === 'maya' ? 'leo' : 'maya';
          let react: string | null = null;
          if (mine && finnHow.current !== 'button') {
            try {
              const res = await waitingOn(other, fetch('/api/classmate', {
                method: 'POST', headers: learnerHeaders({ 'Content-Type': 'application/json' }),
                body: JSON.stringify({ react: { who: other, question: line.bank!.q, answer: mine } }), signal: AbortSignal.timeout(6000),
              }));
              const d = res.ok ? await res.json() : null;
              react = typeof d?.line === 'string' && d.line.trim() ? d.line.trim() : null;
            } catch { /* a ready-made line */ }
          }
          if (over()) { done(); return; }
          tracking.track('tutor_decision', { action: 'classmate_live', kind: 'react', who: other, used: !!react, line: (react ?? '').slice(0, 200), to: mine.slice(0, 200) }, { classmate_turns: 1 });
          classmateWho.current.push(other);
          const reacted = await mateSays(other, react ?? (finnHow.current === 'button' || !mine ? ROOM_REACT[1] : pickOne(ROOM_REACT)));
          if (!reacted || over()) { done(); return; }
          const on = await cues.play({ text: ROOM_TO_ANSWER });
          done();
          if (!on || over()) return;
        }
        if (said && !over() && line.bank) {
          // a bank question: its answer slide (cut short: whatever cut it decides what's next)
          if (!(await runDetour([{ q: line.bank, ask: false }]))) return;
          await endDetour();
        } else if (said && !over() && !line.truth) await answer(q, { asker: mate.name, resume: false });
        else if (said && !over() && line.truth) {
          // The professor turns to the learner, and waits for their call (buttons, typing, or the mic)
          if (await cues.play({ text: turnTo }) && !over()) {
            // (no answer at all: on after FINN_WAIT_MS, was never: a learner who missed the buttons held the lesson for good)
            let quiet = false;
            const wait = (mode: 'buttons' | 'open') => new Promise<string | null>((resolve) => {
              finnCheck.current = resolve;
              setFinnWaiting(mode);
              if (interruptOn) { resumeAfterTurn.current = false; micRef.current.talk(); }   // listen for it too
              patient(() => {
                if (finnCheck.current !== resolve) return;
                finnCheck.current = null;
                setFinnWaiting(false);
                setFinnReply('');
                finnHow.current = 'button';
                quiet = true;
                resolve('');
              }, FINN_WAIT_MS);
            });
            const first = await wait('buttons');
            if (first === null) return;   // moved on: no answer, and no "How did that section go?" on another slide
            const silent = quiet;   // no call at all: as "not sure" (the professor explains what's right), no follow-ups
            // A back-and-forth: a one-click answer, or one with nothing to go on, gets "What makes you say
            // that?"; the learner's words then decide if there's more to ask (up to FINN_FOLLOWUPS times)
            const turns: { who: 'professor' | 'learner'; text: string }[] = silent ? [] : [{ who: 'learner', text: first }];
            let judged: FinnKind | null = null;
            let saidRight = false;   // they've already said what's actually right (the judge's read)
            for (let round = 0; round < FINN_FOLLOWUPS && !silent && !over(); round++) {
              let ask: string | undefined;
              if (round === 0 && finnHow.current === 'button') {
                ask = pickOne(FINN_ASK[finnVerdictKind(first) === 'other' ? 'unsure' : finnVerdictKind(first) as FinnKind]);
              } else {
                const j = await judgeFinn(q, line.truth, turns);
                if (j.kind) judged = j.kind;
                saidRight = !!j.said;
                // (one follow-up at most: once they've given a reason, the professor answers. Was: a second question,
                // much like the first, and the learner said the same thing again)
                if (j.complete || !j.ask || turns.some((t) => t.who === 'professor')) break;
                ask = j.ask;
              }
              if (over()) return;
              turns.push({ who: 'professor', text: ask });
              tracking.track('tutor_decision', { action: 'classmate_followup', round });
              if (!(await cues.play({ text: ask })) || over()) return;
              const more = await wait('open');
              if (more === null) return;
              if (quiet) break;   // (said nothing more: what they said so far decides)
              turns.push({ who: 'learner', text: more });
            }
            const verdict = turns.filter((t) => t.who === 'learner').map((t) => t.text).join(' … ');
            const kind = silent ? 'unsure' : judged ?? finnVerdictKind(first);
            tracking.track('tutor_decision', { action: 'classmate_mistake_answer', answer: silent ? '(no answer)' : verdict.slice(0, 200), kind, ...(silent ? { timedOut: true } : {}) });
            finnResults.current.set(topic, { kind, truth: line.truth });   // for the ending
            if (FINN_REMEMBERS && kind === 'caught' && !ownUp.current) {
              ownUp.current = {
                topic, used: false,
                line: fetch('/api/classmate', {
                  method: 'POST', headers: learnerHeaders({ 'Content-Type': 'application/json' }),
                  body: JSON.stringify({ ownup: { mistake: q, truth: line.truth } }), signal: AbortSignal.timeout(12000),
                }).then((res) => (res.ok ? res.json() : null)).then((d) => {
                  const said = typeof d?.line === 'string' && d.line.trim() ? d.line.trim() : null;
                  if (said) cuesRef.current.preload(said, 'finn');
                  return said;
                }).catch(() => null),
              };
            }
            if (kind !== 'other') feel(kind === 'caught' ? 'finn_caught' : kind === 'fooled' ? 'finn_fooled' : 'finn_unsure', { slide: from, box: null });
            // Fooled or unsure: after the explanation, the topic's helper ("another way to see it")
            const helper = kind === 'fooled' || kind === 'unsure' ? (MORPH_HELPERS ? helperFor(from) : null) : null;
            const you = name ? `, ${name}` : '';
            const how = kind === 'caught'
              ? `The learner CAUGHT the mistake. Start with "Good catch${you}!". If the learner already said what's actually right, tell them they're ` +
                `exactly right in a few words and DON'T repeat the facts they just said (they know them: repeating sounds like you didn't hear them); ` +
                `at most one small new detail. If they didn't say what's right, say it in one short sentence. ` +
                `Then a kind word to ${CLASSMATE_NAME} (it's an easy mix-up). 2 or 3 short sentences.`
              : kind === 'fooled'
                ? `The learner AGREED with ${CLASSMATE_NAME}, so they believe the mistake too. Start with "Actually${you}, that isn't true." Kindly explain what's right and why, ` +
                  `and say it's an easy mix-up, kindly to ${CLASSMATE_NAME} too. If the reason the learner gave is itself true (it's the right fact, or part of it), ` +
                  `say that part is right first, then show how ${CLASSMATE_NAME}'s sentence is different from it. 3 or 4 short sentences.`
                : kind === 'unsure' && silent
                  ? `The learner DIDN'T ANSWER. Start with "Let's look at that one together${you}." Say ${CLASSMATE_NAME} wasn't right, then explain what's right and why. 3 or 4 short sentences.`
                : kind === 'unsure'
                  ? `The learner WASN'T SURE. Start with "That's a tricky one${you}." Say ${CLASSMATE_NAME} wasn't right, then explain what's right and why. 3 or 4 short sentences.`
                  : `Decide from the answer whether the learner caught the mistake. If they did, start with "Good catch${you}!" and say why in a sentence. ` +
                    `If not, start with "Actually${you}, that isn't true." and kindly explain what's right. Kindly to ${CLASSMATE_NAME} too. 2 to 4 short sentences.`;
            // Caught it and said what's right: a quick "exactly right", no explanation they already gave
            const confirmOnly = kind === 'caught' && saidRight;
            if (confirmOnly) tracking.track('tutor_decision', { action: 'classmate_caught_confirmed' });
            const { superseded } = confirmOnly ? { superseded: !(await cues.play({ text: FINN_CAUGHT_RIGHT(you) })) } : await tutor.ask(q, slideContext() +
              `\n${CLASSMATE_NAME}, a classmate, just said this, and it is WRONG on purpose, to see if the learner catches it. What's actually right: ${line.truth}` +
              `\nYou asked the learner if ${CLASSMATE_NAME} was right. ${turns.length > 1
                ? `You talked it through:\n${turns.map((t) => `${t.who === 'professor' ? 'You' : 'Learner'}: ${t.text}`).join('\n')}\nRespond to what they said, building on their reasons.`
                : `The learner answered: "${verdict || '(nothing)'}".`}` +
              `\n${how}${helper ? ' End with one short sentence saying you\'ll show it another way.' : ''} No question at the end.` +
              ` Talk to the learner${name ? ` (${name})` : ''}, not to ${CLASSMATE_NAME}: only the kind word is for ${CLASSMATE_NAME}.`,
              { asker: CLASSMATE_NAME });
            // Finn takes it well: thanks for the catch, or owns the mix-up
            if (!superseded && !over() && (kind === 'caught' || kind === 'fooled' || kind === 'unsure')) await mateSays('finn', pickOne(kind === 'caught' ? FINN_THANKS : FINN_OOPS));
            // (not when the learner talked over the answer: what they said decides what's next)
            if (helper && !superseded && !over() && playerRef.current.slideIndex === from) {
              // Then the topic's helper; "How did that section go?" after it (if the learner is still here)
              finnBusy.current = false;
              tracking.track('tutor_decision', { action: 'helper', why: 'classmate_mistake', kind });
              presentVariant({ title: '', body: '', narration: '', slide: helper, variant: 'helper' }, () => {
                if (over() || playerRef.current.slideIndex !== from) return;
                askSectionCheck(from, to);
              });
              return;
            }
          }
        }
      }
      } finally {
        if (!over()) finnBusy.current = false;
      }
    }
    // Interrupted: what the learner did decides what's next (the lesson comes back
    // here afterwards and asks "How did that section go?" then)
    if (over()) return;
    if (playerRef.current.slideIndex !== from) return;   // the learner went somewhere else meanwhile
    askSectionCheck(from, to);
  };

  return { room, setRoom, roomCount };
}
export type TopicEnd = ReturnType<typeof useTopicEnd>;
