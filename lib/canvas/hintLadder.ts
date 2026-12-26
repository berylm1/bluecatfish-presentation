/*
 * The hint ladder (HINT_LADDER, lib/settings.ts): stuck on one item of a hands-on box, a learner gets a small hint, then a
 * bigger one, then the professor explains it. Here: what a hint is asked with, the check that it doesn't give the answer
 * away, and the ready-made hints for when the AI's don't come. The AI writes them: hintSteps in practice.ts.
 */
import { acceptedAnswers } from './answerMatch';
import type { ActivityElement } from './types';
import { t } from '@/lib/uiText';

/** The item a learner is on: what it is, and what's right for it (for "tap in order": item is the step that comes next) */
export type OnItem = { item: string; correct: string };
export type HintAsk = OnItem & {
  kind: ActivityElement['kind'];
  /** What the box asks ("Sort each food…") */
  prompt: string;
  /** What they've tried for it */
  tried: string[];
  /** What it could be (the groups, the right-hand words, the word bank); in order: the steps already done */
  choices: string[];
};
export type Hints = { small: string; big: string };

/** The boxes with something to be stuck on (not: spots to open, a slider to move) */
export const HINT_KINDS: readonly ActivityElement['kind'][] = ['sort', 'order', 'cards', 'match', 'answer', 'blank'];

/** How far up the ladder the n-th time stuck on one item is */
export const rung = (n: number): 'small' | 'big' | 'explain' => (n <= 1 ? 'small' : n === 2 ? 'big' : 'explain');

const has = (text: string, words: string) => {
  const w = words.trim();
  return !!w && new RegExp(`(^|[^\\p{L}\\p{N}/.])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}\\p{N}/])`, 'iu').test(text);
};

/** Does this hint say the answer? (naming the right group is fine when it's named next to another: "is it A or B?") */
export function tellsAnswer(hint: string, ask: Pick<HintAsk, 'kind' | 'correct' | 'choices'>): boolean {
  const right = ask.kind === 'answer' || ask.kind === 'blank' ? acceptedAnswers(ask.correct).filter((a) => a.length > 1 || /\d/.test(a)) : [ask.correct];
  if (!right.some((a) => has(hint, a))) return false;
  if (ask.kind !== 'sort') return true;
  return !ask.choices.some((c) => c !== ask.correct && has(hint, c));
}

/** The hints when the AI's don't come (slow, offline, or they gave the answer away) */
export function readyHints(ask: HintAsk): Hints {
  const wrong = ask.tried[ask.tried.length - 1];
  switch (ask.kind) {
    case 'order':
      return { small: t('Think about what has to happen before the others can.'), big: ask.choices.length ? t('Look at the last step you got. What could only happen right after it?') : t('Which one could happen with nothing before it? Start there.') };
    case 'cards':
      return { small: t('Think back: when did the lesson talk about this?'), big: t('Say your best guess out loud, then flip it to check.') };
    case 'answer': case 'blank':
      return { small: t('Read it once more, slowly. What is it asking for?'), big: t('Do just the first small step. What do you get?') };
    default:
      return {
        small: t('What do you know about this one? Think back to the slides.'),
        big: wrong ? t('It isn’t “{wrong}”. What does that leave?', { wrong }) : t('Try the choices one at a time. Which one can’t it be?'),
      };
  }
}
