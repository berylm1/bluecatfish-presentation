'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import type { ChatEntry, Speaker } from '@/components/canvas/ClassChat';
import { classmateNamed } from '@/lib/classmates';
import { EXCHANGE_HIDE_MS } from '@/lib/lesson/timings';
import { slideEntryAt } from '@/lib/lesson/playing';
import type { Lesson } from '@/components/lesson/hooks/useLessonSetup';
import type { Memory } from '@/components/lesson/hooks/useLessonMemory';
import type { Screen } from '@/components/lesson/hooks/useLessonSettings';
import type { Playback } from '@/components/lesson/hooks/usePlayback';

/**
 * The class chat's entries: what is said, as it is said (the panel that shows them: components/canvas/ClassChat.tsx).
 */
export function useChatLog({ lesson, now, screen, play }: { lesson: Lesson; now: Memory; screen: Screen; play: Playback }) {
  const { started, deck } = lesson;
  const { classmateSaying } = now;
  const { desk, chatOpen, pulled, wide } = screen;
  const { tutor, player, variant, cues } = play;
  const [chat, setChat] = useState<ChatEntry[]>([]);
  const chatSeq = useRef(0);
  const [chatSeenId, setChatSeenId] = useState(0);     // the last entry seen in the chat (newer ones: a dot on 💬)
  const [matesSeenId, setMatesSeenId] = useState(0);
  /** Something said (or typed, or clicked) goes into the class chat */
  const addLine = useCallback((who: Speaker, text: string, to?: string) => {
    const t = text.trim();
    if (t) setChat((c) => [...c.slice(-199), { id: ++chatSeq.current, kind: 'line', who, text: t, ...(to ? { to } : {}) }]);
  }, []);
  // Who the professor is answering now, when several questions are answered together ("→ Maya" in the chat)
  const answerTo = useRef<string | null>(null);
  // Who is about to answer while the AI writes it (a classmate's reply, the professor's answer slide): "… is thinking" in the chat
  const [pendingWho, setPendingWho] = useState<Speaker | null>(null);
  const waitingOn = useCallback(<T,>(who: Speaker, p: Promise<T>): Promise<T> => {
    setPendingWho(who);
    return p.finally(() => setPendingWho((w) => (w === who ? null : w)));
  }, []);
  const tutorBusy = tutor.thinking || tutor.speaking;
  // The conversation for the transcript, minus the answer being spoken right now
  const lastTalk = tutor.history[tutor.history.length - 1];
  const earlierDialogue = lastTalk && tutor.exchange?.done && lastTalk.question === tutor.exchange.question ? tutor.history.slice(0, -1) : tutor.history;
  const exchangeRef = useRef(tutor.exchange);
  exchangeRef.current = tutor.exchange;
  const tutorBusyRef = useRef(tutorBusy);
  tutorBusyRef.current = tutorBusy;
  // The question + answer box under the slide goes away a while after the answer (the transcript keeps it)
  const { clearExchange } = tutor;
  const clearExchangeRef = useRef(clearExchange);
  clearExchangeRef.current = clearExchange;
  useEffect(() => {
    if (!tutor.exchange?.done || tutor.speaking) return;
    const t = setTimeout(() => clearExchangeRef.current(), EXCHANGE_HIDE_MS);
    return () => clearTimeout(t);
  }, [tutor.exchange, tutor.speaking]);

  /* ------------------------------------------------ the class chat: what's said, as it's said */
  // The slide's narration: one entry per slide (picked up after a question: a new entry), a line per clip
  useEffect(() => {
    // (when it's actually being said: a clip loading during the hello isn't said yet)
    if (!started || player.status !== 'playing' || !player.activeId || !player.captionText || variant) return;
    const key = `${player.activeId}|${player.mode}`;
    const text = player.captionText;
    const slide = player.slideIndex;
    const s = deck.slides[slide];
    const heading = s?.elements.find((e) => e.type === 'text' && e.style === 'title');
    const title = (heading?.type === 'text' ? heading.text : s?.topic ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);
    setChat((c) => {
      // the slide's entry, if only the professor's own short lines came after it ("Nice work!"); after a
      // question or a classmate, a new entry, so the chat reads in order
      const j = slideEntryAt(c);
      const last = c[j];
      if (last?.kind === 'slide' && last.slide === slide) {
        if (last.lines.some((l) => l.key === key && l.text === text)) return c;
        const n = c.slice();
        n[j] = { ...last, lines: [...last.lines, { key, text }] };
        return n;
      }
      return [...c.slice(-199), { id: ++chatSeq.current, kind: 'slide', slide, title, lines: [{ key, text }] }];
    });
  }, [started, player.status, player.activeId, player.mode, player.captionText, player.slideIndex, variant, deck]);
  // The page's own lines (the professor's cues and replies, a classmate's question or mix-up)
  const lastSaying = useRef('');
  useEffect(() => {
    const t = cues.saying;
    if (t && t !== lastSaying.current) addLine(classmateSaying ?? 'professor', t, classmateSaying ? undefined : answerTo.current ?? undefined);
    lastSaying.current = t;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cues.saying]);
  // A question to the professor and the answer, as it streams in. The question only if it isn't
  // there already (typed or said by the learner, or a classmate's line just before); none for the
  // professor's help in a hands-on box (no one asked)
  useEffect(() => {
    const x = tutor.exchange;
    if (!x || x.id === undefined) return;
    const id = x.id;
    setChat((c) => {
      const i = c.findIndex((e) => e.kind === 'answer' && e.exchange === id);
      if (i >= 0) {
        const e = c[i];
        if (e.kind !== 'answer' || (e.text === x.answer && e.done === x.done)) return c;
        const n = c.slice();
        n[i] = { ...e, text: x.answer, done: x.done };
        return n;
      }
      // (the answer's bubble once it has words: an answer held back while classmates ask comes in after them)
      if (!x.answer && !x.done) return c;
      const out = c.slice(-198);
      const mate = classmateNamed(x.asker);
      const who: Speaker | null = x.asker && !mate ? null : mate ?? 'you';
      const q = x.question.trim();
      if (who && !out.slice(-12).some((e) => e.kind === 'line' && e.who === who && e.text === q)) out.push({ id: ++chatSeq.current, kind: 'line', who, text: q });
      out.push({ id: ++chatSeq.current, kind: 'answer', exchange: id, text: x.answer, done: x.done });
      return out;
    });
  }, [tutor.exchange]);
  // What's on screen counts as seen (no dot on 💬 / 🙋 for it)
  useEffect(() => {
    const last = chat[chat.length - 1]?.id ?? 0;
    if ((desk && chatOpen) || pulled === 'chat') setChatSeenId(last);
    if ((wide && chatOpen) || pulled === 'mates') setMatesSeenId(last);
  }, [chat, desk, wide, chatOpen, pulled]);

  return { chat, setChat, chatSeenId, matesSeenId, addLine, answerTo, pendingWho, waitingOn, tutorBusy, earlierDialogue, exchangeRef, tutorBusyRef };
}
export type ChatLog = ReturnType<typeof useChatLog>;
