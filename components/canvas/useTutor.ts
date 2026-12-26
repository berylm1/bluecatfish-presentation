'use client';

import { useCallback, useRef, useState } from 'react';
import { useSpeechQueue } from '@/components/hooks/useSpeechQueue';
import { learnerHeaders } from '@/lib/learnerSession';
import { plainMath } from '@/lib/mathText';
import { noLongDashes } from '@/lib/dashes';
import { reportError } from '@/lib/reportError';
import { t } from '@/lib/uiText';

// Questions for the professor on the canvas page: the learner's question goes
// to /api/conversational/respond (knowledge base + what's on the slide), the
// answer streams back and is spoken sentence by sentence as it arrives.

export type TutorDecision = 'repeat' | 'simplify' | 'advance' | null;
/** asker: who asked (a classmate's name); not set = the learner */
/** id: one per ask (a new question, or the same one asked again, gets a new id) */
export type Exchange = { id?: number; question: string; answer: string; done: boolean; asker?: string };

const HISTORY_TURNS = 6;   // earlier questions the tutor still remembers
const QUIET_MS = 25_000;   // nothing more of the answer for this long: let go of it (was: waited for ever, "thinking")

// ({{…}}: the lesson's own teacher, ages and topic, filled in on the server: lib/canvas/lessonContext.ts.
// Was "a marine biologist … the blue catfish invasion of the Chesapeake Bay" for every lesson: a fractions lesson got "I'm here for our blue catfish lesson")
const VOICE =
  'You are "{{teacher}}", a {{subject}} teacher for {{ages}} year olds, teaching about {{about}}. ' +
  // (1 or 2: the learner can ask for more, "Tell me more" (SHORT_ANSWERS, components/lesson/hooks/useAnythingElse.ts). Was: 2 to 4)
  'Answer the question in 1 or 2 short spoken sentences, like a teacher answering a hand that went up mid-lesson ' +
  '(unless what follows asks for a different length). ' +
  'Talk in the same voice as the slides: funny, a bit goofy, lightly sarcastic about {{jokesAt}} (never about the student), ' +
  'with the facts kept exactly right. No lists or headings: this is read out loud. Plain words only: no LaTeX, no markdown, ' +
  'no backslashes or dollar signs; write a fraction like 1/2. If you don\'t know, say so.';

/** lessonOnly: answer only from the study's lesson (its own words: static vs adaptive), not the knowledge base */
export function useTutor(lessonOnly = false) {
  const lessonRef = useRef(lessonOnly);
  lessonRef.current = lessonOnly;
  const speech = useSpeechQueue();
  const [exchange, setExchange] = useState<Exchange | null>(null);
  const [thinking, setThinking] = useState(false);
  const [history, setHistory] = useState<Exchange[]>([]);   // the conversation so far, for the transcript
  const historyRef = useRef<{ role: 'user' | 'assistant'; content: string }[]>([]);
  const askSeq = useRef(0);

  /**
   * Asks and speaks the answer. Resolves when the answer has been spoken (or
   * was cut off), with the tutor's deck decision if it made one.
   */
  const ask = useCallback(async (question: string, slideContext: string, opts: {
    /** Don't start speaking before this settles (the lesson finishing its sentence); the answer is written meanwhile */
    holdUntil?: Promise<void>;
    /** Awaited just before the first word is said (the "let me think" line finishing: useSpeaking.ts holdOn) */
    before?: () => Promise<void>;
    /** Asked by a classmate (their name), not the learner */
    asker?: string;
    /** How the turn is remembered in the conversation (default: the question, or a classmate's line as theirs) */
    remember?: string;
  } = {}): Promise<{ decision: TutorDecision; superseded: boolean }> => {
    const seq = ++askSeq.current;
    speech.stopSpeaking();
    setExchange({ id: seq, question, asker: opts.asker, answer: '', done: false });
    setThinking(true);
    let decision: TutorDecision = null;
    // Let go of an answer that stops coming (the connection hangs without an error)
    const giveUp = new AbortController();
    let quiet = setTimeout(() => giveUp.abort(), QUIET_MS);
    const stillComing = () => { clearTimeout(quiet); quiet = setTimeout(() => giveUp.abort(), QUIET_MS); };
    let full = '';   // the answer so far
    try {
      const res = await fetch('/api/conversational/respond', {
        method: 'POST',
        signal: giveUp.signal,
        headers: learnerHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          // A classmate's question says who asked it (was: answered as the learner's, "Good question, Kai")
          userText: opts.asker ? `${opts.asker} (a classmate) asks: ${question}` : question,
          topic: '{{about}}',
          stream: true,
          useKnowledgeBase: true,
          ...(lessonRef.current ? { lessonOnly: true } : {}),
          // (cut to fit the server's cap, MAX.systemPrompt 8000: over it the answer is refused outright)
          systemPrompt: `${VOICE}\n\nWhat the learner is looking at right now:\n${slideContext.slice(0, Math.max(500, 7700 - VOICE.length))}\n\nRelate the answer to this slide when it helps.`,
          conversation: historyRef.current.slice(-HISTORY_TURNS * 2),
        }),
      });
      // The answer is on its way; the professor speaks once the lesson's sentence is over
      if (opts.holdUntil) await opts.holdUntil.catch(() => {});
      if (seq !== askSeq.current) { res.body?.cancel().catch(() => {}); return { decision: null, superseded: true }; }   // talked over: drop the answer
      if (res.status === 429 || res.status === 413) {
        // Rate-limited or too long (lib/rateLimit.ts): say so kindly, then carry on
        await opts.before?.();
        if (seq !== askSeq.current) return { decision: null, superseded: true };
        const line = res.status === 413
          ? t('That’s a long one! Could you ask it in a shorter way?')
          : t('Let’s slow down a bit. Ask me again in a moment.');
        speech.beginStream();
        speech.enqueue(line);
        speech.endStream();
        setExchange({ id: seq, question, asker: opts.asker, answer: line, done: true });
        setThinking(false);
        await new Promise((r) => setTimeout(r, 2500));
        return { decision: null, superseded: seq !== askSeq.current };
      }
      if (!res.ok || !res.body) throw new Error(`The professor couldn't answer (${res.status})`);
      const d = res.headers.get('X-Tutor-Decision');
      if (d === 'repeat' || d === 'simplify' || d === 'advance') decision = d;

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      speech.beginStream();
      let raw = '';
      let pending = '';
      let begun = false;
      // What's shown as it comes in: LaTeX the model slipped in ("\\(1/2\\)") as plain 1/2, and no long dashes. A dash at
      // the very end waits for the words after it (they may not have arrived yet)
      const shown = (t: string, over = false) => {
        const tail = over ? '' : t.match(/\s*[—–]+\s*$/)?.[0] ?? '';
        return noLongDashes(plainMath(tail ? t.slice(0, -tail.length) : t)) + tail;
      };
      for (;;) {
        const { done, value } = await reader.read();
        stillComing();
        if (done || seq !== askSeq.current) break;
        if (!begun && opts.before) {
          begun = true;
          await opts.before();
          if (seq !== askSeq.current) break;
        }
        const chunk = decoder.decode(value, { stream: true });
        raw += chunk;
        full = shown(raw);
        pending += chunk;
        setThinking(false);
        setExchange({ id: seq, question, asker: opts.asker, answer: full, done: false });
        // Speak each finished sentence right away
        let m;
        while ((m = pending.match(/^([\s\S]*?[.!?])(\s+)([\s\S]*)$/))) {
          speech.enqueue(noLongDashes(plainMath(m[1])));
          pending = m[3];
        }
      }
      if (seq === askSeq.current && pending.trim()) speech.enqueue(noLongDashes(plainMath(pending)));
      speech.endStream();
      full = shown(raw, true);
      // A classmate's line is remembered as theirs, not as something the learner said
      historyRef.current.push({ role: 'user', content: opts.remember ?? (opts.asker ? `(${opts.asker}, a classmate, said: ${question})` : question) }, { role: 'assistant', content: full });
      setExchange({ id: seq, question, asker: opts.asker, answer: full, done: true });
      setHistory((h) => [...h.slice(-19), { id: seq, question, asker: opts.asker, answer: full, done: true }]);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      reportError('tutor', msg);
      await opts.before?.();
      if (seq === askSeq.current) {
        // The connection failed: said in the professor's words, not the browser's ("Failed to fetch"), after whatever of the
        // answer came. The speech is ended either way. Was: an answer cut off halfway left it waiting for more for ever,
        // and the lesson never went on
        const line = t('Oops, I lost my connection there. Ask me again in a moment.');
        if (!full) speech.beginStream();
        speech.enqueue(line);
        speech.endStream();
        setExchange({ id: seq, question, asker: opts.asker, answer: full ? `${full.trim()}… ${line}` : line, done: true });
      }
      decision = null;
    } finally {
      clearTimeout(quiet);
      if (seq === askSeq.current) setThinking(false);
    }
    // Wait until the spoken answer is over (endStream drains the rest)
    await new Promise<void>((resolve) => {
      const started = Date.now();
      let heard = false;
      const t = setInterval(() => {
        const speaking = speechRef.current.isSpeaking;
        if (speaking) heard = true;
        if (seq !== askSeq.current || (heard && !speaking) || (!heard && Date.now() - started > 3000)) {
          clearInterval(t);
          resolve();
        }
      }, 150);
    });
    const superseded = seq !== askSeq.current;
    return { decision: superseded ? null : decision, superseded };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The latest speaking state, for the wait above
  const speechRef = useRef(speech);
  speechRef.current = speech;

  /** Stop now (a new question, or the learner moved on). */
  const cancel = useCallback(() => {
    askSeq.current++;
    speechRef.current.stopSpeaking();
    setThinking(false);
  }, []);

  return {
    ask,
    cancel,
    /** Talking over the answer: finish the sentence being said, then stop (the learner gets the next turn). */
    finishSentence: () => { askSeq.current++; speechRef.current.finishSentence(); },
    speaking: speech.isSpeaking,
    thinking,
    exchange,
    history,
    clearExchange: () => setExchange(null),
  };
}
