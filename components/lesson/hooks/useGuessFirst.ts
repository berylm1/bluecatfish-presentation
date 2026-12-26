'use client';

import { useEffect, useRef, useState } from 'react';
import { GUESS_GAP_MS, GUESS_MAX, GUESS_WAIT_MS } from '@/lib/settings';
import { guessFor, type ReadyGuess } from '@/lib/canvas/guess';
import { isIntroId } from '@/lib/canvas/intro';
import { learnerHeaders } from '@/lib/learnerSession';
import { t } from '@/lib/uiText';
import type { Lesson } from '@/components/lesson/hooks/useLessonSetup';
import type { Memory } from '@/components/lesson/hooks/useLessonMemory';
import type { Screen } from '@/components/lesson/hooks/useLessonSettings';
import type { Playback } from '@/components/lesson/hooks/usePlayback';
import type { ChatLog } from '@/components/lesson/hooks/useChatLog';

/**
 * Guess first (GUESS_FIRST): once a topic has been introduced, the professor asks for a guess at something it's about to
 * teach (Slide.guess), and waits for one: an idea tapped, their own (typed or said), or "Skip this". When the box that
 * tells the answer has been said, he comes back to it: "Remember your guess?". No score, never "wrong".
 */
export function useGuessFirst({ lesson, now, screen, play, chatLog }: { lesson: Lesson; now: Memory; screen: Screen; play: Playback; chatLog: ChatLog }) {
  const { deck, topicOf, guessFirst, started } = lesson;
  const { guessRef, finnBusy, finnTurn, finnCheck, setFinnWaiting, setFinnReply, finnHow, micRef, resumeAfterTurn, answeredAt, learnerAskedAt, mateTalkAt, detourBusy, meter, patient, helpComing, askTurn } = now;
  const { interruptOn } = screen;
  const { player, playerRef, cuesRef, variantNow, tracking } = play;
  const { tutorBusyRef } = chatLog;
  const [asking, setAsking] = useState<ReadyGuess | null>(null);                        // the question on the screen
  const [recalled, setRecalled] = useState<{ guess: string } | null>(null);              // "Your guess: …", while he comes back to it
  const guessed = useRef<{ topic: number; at: string; line: Promise<string> } | null>(null);   // their guess, waiting for its answer
  const count = useRef(0);
  const lastTopic = useRef(-9);

  /** What he says when the answer is out: ready-made for one of the ideas, else written for what they said */
  const recallLine = async (g: ReadyGuess, mine: string): Promise<string> => {
    const plain = t('Remember your guess? You said “{guess}”. Now you know: {answer}.', { guess: mine, answer: g.answer.replace(/[.!?]+$/, '') });
    if (mine.toLowerCase() === g.answer.toLowerCase()) return t('Remember your guess? You said “{guess}”, and that’s just what we found out!', { guess: mine });
    if (g.ideas.includes(mine)) return plain;
    try {
      const res = await fetch('/api/tutor/practice', {
        method: 'POST', headers: learnerHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ kind: 'guess', question: g.ask, answer: g.answer, tried: mine }), signal: AbortSignal.timeout(12000),
      });
      const line = res.ok ? (await res.json()).line : '';
      return typeof line === 'string' && line.trim() ? line.trim() : plain;
    } catch {
      return plain;
    }
  };

  /** On with the lesson from where it waited, if nothing else took over */
  const goOn = (id: string) => { if (playerRef.current.activeId === id) playerRef.current.nextClip(); };
  /** turn: the learner's turn (askTurn) as it began. A newer one (they typed "next", or a question) carries the lesson on itself */
  const goOnIfQuiet = (id: string, turn: number) => {
    playerRef.current.release();   // (what took over, "I'm lost" say, carries the lesson on itself when it's done)
    setTimeout(() => {
      const p = playerRef.current;
      if (askTurn.current === turn && !helpComing.current && !detourBusy.current && !tutorBusyRef.current && !variantNow.current && !finnBusy.current && p.status === 'paused') goOn(id);
    }, 400);
  };

  const ask = async (id: string, g: ReadyGuess) => {
    const topic = topicOf[playerRef.current.slideIndex] ?? 0;
    count.current++;
    lastTopic.current = topic;
    const my = ++finnTurn.current, turn = askTurn.current;
    finnBusy.current = true;   // (their turn, like after a classmate: Next, "I'm lost"… call it off)
    tracking.track('tutor_decision', { action: 'guess_ask', question: g.ask.slice(0, 200) });
    setAsking(g);
    let callOff = () => {};
    const answered = new Promise<string | null>((resolve) => {
      finnCheck.current = resolve;
      setFinnWaiting('guess');
      // (the ideas can be tapped while the question is being said; the wait starts after it)
      void cuesRef.current.play({ text: g.ask }).then(() => {
        if (finnCheck.current !== resolve) return;
        if (interruptOn && micRef.current.status === 'idle') { resumeAfterTurn.current = false; micRef.current.talk(); }
        callOff = patient(() => {
          if (finnCheck.current !== resolve) return;
          finnCheck.current = null;
          setFinnWaiting(false);
          setFinnReply('');
          finnHow.current = 'button';
          resolve('');
        }, GUESS_WAIT_MS);
      });
    });
    const mine = await answered;
    callOff();
    setAsking(null);
    const over = mine === null || finnTurn.current !== my;
    if (!over) finnBusy.current = false;
    if (over) { goOnIfQuiet(id, turn); return; }
    cuesRef.current.stop();   // (answered while it was still being said)
    const guess = mine.trim().replace(/\s+/g, ' ').slice(0, 80);
    tracking.track('tutor_decision', { action: 'guess_answer', how: guess ? finnHow.current : 'none', answer: guess, question: g.ask.slice(0, 120) });
    if (guess) guessed.current = { topic, at: g.at, line: recallLine(g, guess).then((line) => { cuesRef.current.preload(line); return line; }) };
    if (guess) mineRef.current = guess;
    const ok = await cuesRef.current.play({ text: guess ? t('Interesting! Let’s find out.') : t('Let’s find out!') });
    if (ok && finnTurn.current === my) goOn(id); else goOnIfQuiet(id, turn);
  };
  const mineRef = useRef('');

  const recall = async (id: string) => {
    const g = guessed.current, turn = askTurn.current;
    guessed.current = null;
    if (!g) { goOn(id); return; }
    const line = await g.line;
    if (playerRef.current.activeId !== id) return;
    tracking.track('tutor_decision', { action: 'guess_recall' });
    setRecalled({ guess: mineRef.current });
    const ok = await cuesRef.current.play({ text: line });
    setRecalled(null);
    if (ok) goOn(id); else goOnIfQuiet(id, turn);
  };

  const boxKey = (id: string) => `${deck.slides[playerRef.current.slideIndex]?.id}:${id}`;
  const asked = useRef(new Set<string>());   // topics asked about (a part said again doesn't ask again)
  guessRef.current = {
    due: (el) => {
      if (!guessFirst || !started || detourBusy.current || variantNow.current || finnBusy.current || tutorBusyRef.current) return false;
      if (!isIntroId(el.id)) return guessed.current?.at === boxKey(el.id);
      const i = playerRef.current.slideIndex, topic = topicOf[i] ?? 0;
      const g = guessFor(deck.slides, i);
      if (!g || asked.current.has(g.slideId) || count.current >= GUESS_MAX || topic - lastTopic.current < 2) return false;
      if (Date.now() - Math.max(answeredAt.current, learnerAskedAt.current, mateTalkAt.current) < GUESS_GAP_MS) return false;
      return meter.current.overall().level !== 'confused';   // (a learner who's struggling gets the lesson, no puzzle on top)
    },
    run: (el) => {
      if (!isIntroId(el.id)) { void recall(el.id); return; }
      const g = guessFor(deck.slides, playerRef.current.slideIndex);
      if (!g) { goOn(el.id); return; }
      asked.current.add(g.slideId);
      void ask(el.id, g);
    },
  };
  // The question is voiced while the topic is being introduced, so it follows at once
  useEffect(() => {
    if (!started || !guessFirst || !isIntroId(player.activeId)) return;
    const g = guessFor(deck.slides, player.slideIndex);
    if (g && !asked.current.has(g.slideId) && count.current < GUESS_MAX) cuesRef.current.preload(g.ask);
  }, [started, guessFirst, player.activeId, player.slideIndex, deck, cuesRef]);
  // Left the topic before its answer was said: the guess is let go
  useEffect(() => { if (guessed.current && guessed.current.topic !== topicOf[player.slideIndex]) guessed.current = null; }, [player.slideIndex, topicOf]);

  /** The lesson starts over: it can ask again */
  const forgetGuesses = () => { guessed.current = null; asked.current.clear(); count.current = 0; lastTopic.current = -9; answeredAt.current = 0; setAsking(null); setRecalled(null); };
  return { guessAsking: asking, guessRecalled: recalled, forgetGuesses };
}
export type GuessFirst = ReturnType<typeof useGuessFirst>;
