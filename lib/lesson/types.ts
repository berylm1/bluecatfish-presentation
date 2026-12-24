import type { BankQuestion } from '@/lib/canvas/types';
import type { ClassmateId } from '@/lib/classmates';

/*
 * Shapes the parts of the lesson page share.
 */

export type FinnKind = 'caught' | 'fooled' | 'unsure';

/** How the learner did on Finn's deliberate mistake in a topic (for the ending). */
export type FinnResult = { kind: 'caught' | 'fooled' | 'unsure' | 'other'; truth: string };

/** What a classmate says at a topic's end: a question, or (truth set: Finn) a mistake for the learner to catch. */
export type FinnLine = { question: string; truth?: string; who: ClassmateId; bank?: BankQuestion };
/** What "Tell me more" can expand: a bank answer (its full narration), or the professor's live answer (a fuller one) */
export type MoreItem = { key: string; label: string; area?: number } & ({ kind: 'bank'; q: BankQuestion } | { kind: 'live'; question: string });
