import type { Concept } from '@/lib/canvas/types';
import { learnerHeaders } from '@/lib/learnerSession';
import type { FinnKind } from '@/lib/lesson/types';

/*
 * Questions the lesson page puts to the server's AI. Each gives a safe answer when the server is slow or fails.
 */

/** Is the learner's answer on Finn's mistake complete, or is there a follow-up to ask? (On any failure: complete.) */
export async function judgeFinn(mistake: string, truth: string, turns: { who: 'professor' | 'learner'; text: string }[]): Promise<{ kind: FinnKind | null; complete: boolean; said?: boolean; ask?: string }> {
  try {
    const res = await fetch('/api/classmate', {
      method: 'POST',
      headers: learnerHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ followup: { mistake, truth, turns } }),
      signal: AbortSignal.timeout(8000),
    });
    const d = res.ok ? await res.json() : null;
    return d ? { kind: d.kind ?? null, complete: d.complete !== false, said: d.said === true, ask: d.ask } : { kind: null, complete: true };
  } catch {
    return { kind: null, complete: true };
  }
}

/**
 * Explain it to Finn: did the learner get the idea across, and what Finn says next (his line: null, a ready-made one).
 * followup: Finn may still ask once about the missing part. got null: it couldn't be checked (Finn just thanks them)
 */
export async function judgeExplain(idea: Concept, taught: string, turns: { who: 'finn' | 'learner'; text: string }[], followup: boolean):
  Promise<{ got: 'yes' | 'partly' | 'no' | null; line: string | null }> {
  try {
    const res = await fetch('/api/classmate', {
      method: 'POST',
      headers: learnerHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ explain: { idea: { name: idea.name, means: idea.means }, taught, turns, followup } }),
      signal: AbortSignal.timeout(12000),
    });
    const d = res.ok ? await res.json() : null;
    const got = d?.got === 'yes' || d?.got === 'partly' || d?.got === 'no' ? d.got : null;
    return { got, line: typeof d?.line === 'string' && d.line.trim() ? d.line.trim() : null };
  } catch {
    return { got: null, line: null };
  }
}
/** A guiding question for the learner's question (null: just answer it) */
export async function guideFor(question: string, context: string): Promise<string | null> {
  try {
    const res = await fetch('/api/tutor/guide', {
      method: 'POST', headers: learnerHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ question, context }), signal: AbortSignal.timeout(6000),
    });
    const d = res.ok ? await res.json() : null;
    return d?.guide === true && typeof d.ask === 'string' && d.ask.trim() ? d.ask.trim() : null;
  } catch {
    return null;
  }
}
/** Finn's question for "Explain it to Finn", written for the idea (null: the ready-made one) */
export async function explainQuestion(idea: Concept, taught: string, name: string): Promise<string | null> {
  try {
    const res = await fetch('/api/classmate', {
      method: 'POST', headers: learnerHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ explain: { ask: true, idea: { name: idea.name, means: idea.means }, taught, name } }), signal: AbortSignal.timeout(15000),
    });
    const d = res.ok ? await res.json() : null;
    return typeof d?.line === 'string' && d.line.trim() ? d.line.trim() : null;
  } catch {
    return null;
  }
}
