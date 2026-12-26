'use client';

import { useState, useRef, useEffect } from 'react';
import type { Concept } from '@/lib/canvas/types';
import { CLASSMATE_NAME } from '@/lib/voice';
import { EXPLAIN_TO_FINN, LIVE_CLASSMATES, EXPLAIN_MAX, EXPLAIN_WAIT_MS } from '@/lib/settings';
import { explainsToFinn } from '@/lib/canvas/profile';
import { t } from '@/lib/uiText';
import { explainQuestion, judgeExplain } from '@/lib/lesson/ask';
import { pickOne, EXPLAIN_THANKS, EXPLAIN_GOT_IT } from '@/lib/lesson/lines';
import type { Lesson } from '@/components/lesson/hooks/useLessonSetup';
import type { Memory } from '@/components/lesson/hooks/useLessonMemory';
import type { Screen } from '@/components/lesson/hooks/useLessonSettings';
import type { Playback } from '@/components/lesson/hooks/usePlayback';
import type { Confusion } from '@/components/lesson/hooks/useConfusion';
import type { Speaking } from '@/components/lesson/hooks/useSpeaking';
import type { Classmates } from '@/components/lesson/hooks/useClassmates';

/**
 * "Explain it to Finn": he asks about the topic's main idea, the learner explains it, and he says what clicked.
 */
export function useExplainToFinn({ lesson, now, screen, play, conf, speech, mates }: { lesson: Lesson; now: Memory; screen: Screen; play: Playback; conf: Confusion; speech: Speaking; mates: Classmates }) {
  const { isStatic, study, profile, deck, topicOf, started, learnerName, slideText } = lesson;
  const {
    classmateTopics, meter, classmateWho, mateTalkAt, finnBusy, setClassmateSaying, finnCheck, setFinnWaiting, resumeAfterTurn, micRef, setFinnReply,
    finnHow, patient } = now;
  const { classmateOnRef, interruptOn } = screen;
  const { player, tracking, cues, playerRef, tutor } = play;
  const { meterNow, feel } = conf;
  const { headsUp, mateSays, slideContext } = speech;
  const { struggled, topicName } = mates;
  const [explainAsk, setExplainAsk] = useState('');   // what Finn asked them to explain (on the answer box)
  // Explain it to Finn: how many times so far, the topic of the last one, and the ideas he's asked about
  const explainCount = useRef(0);
  const explainLast = useRef(-99);
  const explainedIdeas = useRef(new Set<string>());
  const explainAsks = useRef(new Map<string, Promise<string | null>>());   // Finn's question, by idea (made ahead)
  /**
   * Explain it to Finn (EXPLAIN_TO_FINN): the idea Finn asks about at this topic's end, or null (not due here). From the
   * lesson's 2nd topic, every other topic at most, EXPLAIN_MAX a lesson; never in the static version, the study, with the
   * classmates off or the lesson's own setting off, nor when the topic went badly (a classmate's question helps then).
   * The idea: one this topic taught that the most others build on (its main one), else its last; a lesson without
   * ideas for it (no concept map): the topic itself, its main point.
   */
  function explainIdeaFor(topic: number): Concept | null {
    if (!EXPLAIN_TO_FINN || isStatic || study || !LIVE_CLASSMATES || !classmateOnRef.current || !explainsToFinn(profile, deck.lessonId)) return null;
    if (explainCount.current >= EXPLAIN_MAX || topic < 1 || topic - explainLast.current < 2 || classmateTopics.current.has(topic)) return null;
    if (meter.current.topic(topic).level === 'confused' || struggled(topic)) return null;
    // (the lesson's ideas even when the concept map is switched off for the classmates: it's only which idea to ask about)
    const ideas = (Array.isArray(deck.concepts?.ideas) ? deck.concepts.ideas : []).map((c) => ({ ...c, needs: Array.isArray(c.needs) ? c.needs : [] }));
    const at = new Map(deck.slides.map((s, i) => [s.id, i]));
    const here = ideas.filter((c) => { const i = at.get(c.slide); return i !== undefined && topicOf[i] === topic && !!c.name?.trim() && !explainedIdeas.current.has(c.id); });
    if (!here.length) {
      // No ideas for it: the topic's main point (checked against what its slides say)
      const first = topicOf.indexOf(topic);
      const name = topicName(topic).trim();
      return first >= 0 && name && !explainedIdeas.current.has(`topic-${topic}`) ? { id: `topic-${topic}`, name, means: '', slide: deck.slides[first].id, needs: [] } : null;
    }
    const usedBy = (c: Concept) => ideas.filter((o) => o.needs.includes(c.id)).length;
    return [...here].sort((a, b) => usedBy(b) - usedBy(a) || (at.get(b.slide) ?? 0) - (at.get(a.slide) ?? 0))[0];
  }
  // Explain it to Finn: on a topic's last slide, his question is written ahead (when it's due there), so it's ready
  useEffect(() => {
    const i = player.slideIndex;
    if (!started || i < 0 || topicOf[i + 1] === topicOf[i]) return;
    const idea = explainIdeaFor(topicOf[i] ?? 0);
    if (idea && !explainAsks.current.has(idea.id)) explainAsks.current.set(idea.id, explainQuestion(idea, topicTaught(topicOf[i] ?? 0), learnerName.trim()));
    // (the moment the slide starts: not again as the meter or the name change)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player.slideIndex, started]);
  /** What a topic's slides say (for checking an explanation against) */
  function topicTaught(topic: number) {
    return deck.slides.map((_, i) => i).filter((i) => topicOf[i] === topic).map(slideText).join(' | ').slice(0, 3000);
  }
  /**
   * Explain it to Finn: he asks, the learner explains (said, typed, or "I'm not sure"), the AI checks it against the idea.
   * Got it: Finn says what clicked. Not quite: Finn asks once about the missing part. Still not, or not sure: the
   * professor fills in, kindly, and Finn thanks them. Each step is recorded (explain_ask, explain_answer).
   */
  async function explainTurn(topic: number, idea: Concept, over: () => boolean) {
    explainCount.current++;
    explainLast.current = topic;
    explainedIdeas.current.add(idea.id);
    classmateTopics.current.add(topic);
    const name = learnerName.trim();
    // (his question: written for the idea while the topic's last slide played; not ready in a few seconds, or it
    // failed its check: the ready-made one)
    const made = explainAsks.current.get(idea.id) ?? explainQuestion(idea, topicTaught(topic), name);
    const live = await Promise.race([made, new Promise<null>((r) => setTimeout(() => r(null), 5000))]);
    if (over()) return;
    const ask = live ?? (name
      ? t("Wait, {name}, I still don't really get “{idea}”. Can you explain it to me?", { name, idea: idea.name.trim() })
      : t("Wait, I still don't really get “{idea}”. Can you explain it to me?", { idea: idea.name.trim() }));
    tracking.track('tutor_decision', { action: 'explain_ask', idea: idea.name.slice(0, 120), live: !!live, ...meterNow(topic) }, { classmate_turns: 1 });
    classmateWho.current.push('finn');
    mateTalkAt.current = Date.now();
    finnBusy.current = true;
    try {
      cues.preload(ask, 'finn');
      await headsUp('finn');
      if (over()) { setClassmateSaying(null); return; }
      if (!(await mateSays('finn', ask)) || over()) return;
      const taught = topicTaught(topic);
      const turns: { who: 'finn' | 'learner'; text: string }[] = [{ who: 'finn', text: ask }];
      // (their answer: the box under the slide, the chat, or the mic. No answer at all: as "not sure")
      const wait = () => new Promise<string | null>((resolve) => {
        finnCheck.current = resolve;
        setFinnWaiting('explain');
        if (interruptOn) { resumeAfterTurn.current = false; micRef.current.talk(); }
        patient(() => {
          if (finnCheck.current !== resolve) return;
          finnCheck.current = null;
          setFinnWaiting(false);
          setFinnReply('');
          finnHow.current = 'button';
          resolve('');
        }, EXPLAIN_WAIT_MS);
      });
      let got: 'yes' | 'partly' | 'no' | 'unsure' | null = 'unsure';
      let rounds = 0;
      for (let round = 0; round < 2; round++) {
        setExplainAsk(turns[turns.length - 1].text);
        const mine = await wait();
        if (mine === null || over()) return;   // moved on
        if (!mine.trim() || finnHow.current === 'button') { got = 'unsure'; break; }   // "I'm not sure", or nothing
        rounds++;
        turns.push({ who: 'learner', text: mine.slice(0, 600) });
        setClassmateSaying('finn');   // (Finn's thinking: his chip on the slide)
        const j = await judgeExplain(idea, taught, turns, round === 0);
        setClassmateSaying(null);
        if (over()) return;
        got = j.got;
        if (j.got === 'yes' || j.got === null) {
          await mateSays('finn', j.line ?? t(pickOne([...EXPLAIN_THANKS])));
          break;
        }
        if (round === 0 && j.line) {
          turns.push({ who: 'finn', text: j.line });
          if (!(await mateSays('finn', j.line)) || over()) return;
          continue;
        }
        break;
      }
      tracking.track('tutor_decision', { action: 'explain_answer', idea: idea.name.slice(0, 120), got: got ?? 'unchecked', rounds, how: rounds ? finnHow.current : 'none',
        answer: turns.filter((x) => x.who === 'learner').map((x) => x.text).join(' … ').slice(0, 300) });
      if (got === 'yes') feel('explain_good', { slide: playerRef.current.slideIndex, box: null });
      else if (got) feel('explain_missed', { slide: playerRef.current.slideIndex, box: null });
      if (got === 'yes' || got === null || over()) return;
      // Not quite, or not sure: the professor fills in what's missing (what they got right first), and Finn thanks them
      const said = turns.filter((x) => x.who === 'learner').map((x) => x.text);
      const you = name ? `, ${name}` : '';
      const how = got === 'unsure'
        ? `The learner wasn't sure, or didn't answer. Start with "No problem${you}, let's look at it together." Then explain the idea simply.`
        : `The learner tried to explain it: "${said.join(' … ')}". Start by saying, in a few words, what they got right (never say they were wrong), then explain simply the part that's missing.`;
      const { superseded } = await tutor.ask(ask, slideContext() +
        `\n${CLASSMATE_NAME}, a classmate, asked the learner to explain an idea to him: ${idea.name}${idea.means ? ` (${idea.means})` : ''}. ${how}` +
        ` 2 or 3 short sentences, in kid words, kind. No question at the end. Talk to the learner${name ? ` (${name})` : ''}.`,
        { asker: CLASSMATE_NAME });
      if (!superseded && !over()) await mateSays('finn', t(pickOne([...EXPLAIN_GOT_IT])));
    } finally {
      setExplainAsk('');
      setClassmateSaying(null);
      if (!over()) finnBusy.current = false;
    }
  }

  return { explainAsk, explainIdeaFor, explainTurn };
}
export type ExplainToFinn = ReturnType<typeof useExplainToFinn>;
