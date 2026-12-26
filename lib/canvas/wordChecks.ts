/*
 * Two checks that need no AI, from the research papers: an answer that only says its question again, and a quiz question
 * whose right choice gives itself away by its length.
 */
import type { BankQuestion, Deck, QuizQuestion } from './types';
import { speakingOrder, spokenText } from './queue';

const SMALL = new Set(('a an and are as at be been being but by can could did do does for from had has have he her his how i if in into is it its ' +
  'just like may might more most much no not of on one only or our really she should so some than that the their them then there these they this ' +
  'those to too up us very was we well were what when where which who why will with would yes you your because reason means mean called').split(' '));

/** A word without its ending ("whiskers" and "whisker", "swimming" and "swim" count as the same) */
const stem = (w: string) => w.replace(/'s$/, '').replace(/(?:ies)$/, 'y').replace(/([a-z])\1(?:ing|ed|er)$/, '$1').replace(/(?:ing|ed|es|er|ly|s|e)$/, '');
const words = (text: string) => (text.toLowerCase().replace(/’/g, "'").match(/[\p{L}\p{N}][\p{L}\p{N}']*/gu) ?? []);
const content = (text: string) => words(text).filter((w) => !SMALL.has(w)).map(stem).filter(Boolean);

/** Does this answer say nothing its question doesn't ("They have whiskers because they have whiskers")? */
export function onlyRepeats(question: string, answer: string): boolean {
  // ("Yes, …" answers a yes-or-no question; a sum's answer is its numbers)
  if (/^\s*(yes|yep|yeah|no|nope)\b/i.test(answer) || /\d/.test(answer)) return false;
  const said = new Set(content(answer));
  if (!said.size) return false;   // (nothing said: other checks see to it)
  const asked = new Set(content(question));
  const fresh = [...said].filter((w) => !asked.has(w));
  // (one new word can be the whole answer: "What do they eat?" "They eat crabs.")
  return fresh.length === 0;
}

/** The class questions whose answer slide only says the question again */
export const emptyAnswers = (deck: Deck): BankQuestion[] =>
  (deck.bank && !deck.bank.off ? deck.bank.questions : []).filter((q) => onlyRepeats(q.q, speakingOrder(q.slide).map(spokenText).join(' ')));

/** Can the right choice be picked by its length alone (much longer than every other one)? */
export function givesItselfAway(q: Pick<QuizQuestion, 'choices' | 'answer'>): boolean {
  const n = q.choices.map((c) => c.trim().length);
  const others = n.filter((_, i) => i !== q.answer);
  const longest = Math.max(...others);
  return n[q.answer] >= longest * 1.6 && n[q.answer] - longest >= 12;
}
