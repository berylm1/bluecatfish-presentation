'use client';

import { useCallback } from 'react';
import type { Memory } from '@/components/lesson/hooks/useLessonMemory';
import type { ChatLog } from '@/components/lesson/hooks/useChatLog';

/**
 * Whose turn it is to talk: taking over from a classmate, and the learner's answer to one (typed, said or a button).
 */
export function useFloor({ now, chatLog }: { now: Memory; chatLog: ChatLog }) {
  const { finnBusy, finnTurn, setClassmateSaying, finnCheck, setFinnWaiting, setFinnReply, finnHow, micRef, skipTranscript, answeredAt } = now;
  const { addLine } = chatLog;
  const takeOverFromFinn = useCallback(() => {
    if (!finnBusy.current) return;
    finnBusy.current = false;
    finnTurn.current++;
    setClassmateSaying(null);
  }, [finnBusy, finnTurn, setClassmateSaying]);
  const finnVerdict = useCallback((verdict: string | null, how: 'voice' | 'button' | 'typed', inChat = false) => {
    const done = finnCheck.current;
    if (!done) return false;
    if (verdict && !inChat) addLine('you', verdict);   // (typed in the ask box: already in the chat)
    finnCheck.current = null;
    answeredAt.current = Date.now();
    setFinnWaiting(false);
    setFinnReply('');
    finnHow.current = how;
    // Answered with a button or typing while the mic listens: stop it, and ignore what it heard
    const mic = micRef.current;
    if (how !== 'voice' && (mic.status === 'listening' || mic.status === 'processing')) {
      skipTranscript.current = true;
      if (mic.status === 'listening') mic.talk();
    }
    done(verdict);
    return true;
  }, [addLine, answeredAt, finnCheck, finnHow, micRef, setFinnReply, setFinnWaiting, skipTranscript]);

  return { takeOverFromFinn, finnVerdict };
}
export type Floor = ReturnType<typeof useFloor>;
