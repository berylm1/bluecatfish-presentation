import type { SectionState } from '@/lib/learnerState';
import type { Deck } from '@/lib/canvas/types';
import { CLASSMATE_NAME } from '@/lib/voice';
import { t } from '@/lib/uiText';
import { ConfusionMeter, atLeast } from '@/lib/confusion';
import { TEACHER } from '@/lib/lesson/teacher';
import type { FinnResult } from '@/lib/lesson/types';

/*
 * The lesson's ending: what was covered, what the learner did, what was hardest.
 */

/** What the learner covered, in one quick line: the lesson's recap if it's the short kind, else its parts by name */
export function shortRecap(deck: Deck): string {
  const r = deck.recap?.replace(/\s+/g, ' ').trim() ?? '';
  if (r && r.length <= 260 && /^you\b/i.test(r)) return /[.!?]$/.test(r) ? r : `${r}.`;
  const parts = [...new Set(deck.slides.map((s) => s.topic?.trim()).filter((t): t is string => !!t))];
  if (!parts.length) return '';
  return t('You covered {parts}.', { parts: listed(parts) });
}
export const listed = (items: string[]) => (items.length > 1 ? t('{list} and {last}', { list: items.slice(0, -1).join(', '), last: items[items.length - 1] }) : items[0] ?? '');

/** The ending, said once: what they covered, what they did, how long, and a sign-off */
export function endingLine(a: { name: string; covered: string; solved: number; quiz: { right: number; of: number } | null; finn: boolean[]; questions: number; minutes: number }): string {
  const did: string[] = [];
  // (in the lesson's language: t(); an English lesson says exactly what it always did)
  const mate = CLASSMATE_NAME;
  if (a.solved) did.push(a.solved === 1 ? t('solved a hands-on activity') : t('solved {n} hands-on activities', { n: a.solved }));
  if (a.quiz) did.push(a.quiz.right === a.quiz.of ? t('got the entire quiz right') : t('got {right} of {of} on the quiz', { right: a.quiz.right, of: a.quiz.of }));
  const caught = a.finn.filter(Boolean).length;
  if (caught) did.push(caught === a.finn.length ? (caught === 1 ? t("caught {mate}'s mix-up", { mate }) : t("caught all {n} of {mate}'s mix-ups", { n: caught, mate })) : t("caught {n} of {mate}'s {of} mix-ups", { n: caught, mate, of: a.finn.length }));
  if (a.questions) did.push(a.questions === 1 ? t('asked a great question') : t('asked {n} great questions', { n: a.questions }));
  return [
    a.name ? t('Great work, {name}!', { name: a.name }) : t('Great work!'),
    a.covered,
    did.length ? t('You {things}.', { things: listed(did) }) : '',
    a.minutes ? (a.minutes === 1 ? t('You stayed locked in for a whole minute.') : t('You stayed locked in for a big {n} minutes.', { n: a.minutes })) : '',
    TEACHER.signOff,
  ].filter(Boolean).join(' ');
}

/** The topic the learner found hardest (by self-checks, "I'm lost"s, simpler/repeat requests, Finn's mistakes believed), or null if none was hard. */
export function hardestTopic(deck: Deck, topicOf: number[], stateOf: (topic: number) => SectionState, finn?: ReadonlyMap<number, FinnResult>): string | null {
  let best: { name: string; score: number } | null = null;
  for (const topic of new Set(topicOf)) {
    const st = stateOf(topic);
    const fk = finn?.get(topic)?.kind;
    const score = (st.self_check === 'lost' ? 3 : st.self_check === 'kind' ? 1.5 : 0)
      + st.confusion_marks + 0.5 * (st.simplify_requests + st.repeats)
      + (fk === 'fooled' ? 1.5 : fk === 'unsure' ? 1 : 0);
    const name = deck.slides[topicOf.indexOf(topic)]?.topic?.trim();
    if (name && score >= 1 && (!best || score > best.score)) best = { name, score };
  }
  return best?.name ?? null;
}

/** The topic the confusion meter found hardest (unsure or worse; the highest score), or null (was: hardestTopic's count-based guess) */
export function meterHardest(deck: Deck, topicOf: number[], m: ConfusionMeter): string | null {
  let best: { name: string; score: number } | null = null;
  for (const topic of new Set(topicOf)) {
    const r = m.topic(topic);
    const name = deck.slides[topicOf.indexOf(topic)]?.topic?.trim();
    if (name && atLeast(r.level, 'unsure') && (!best || r.score > best.score)) best = { name, score: r.score };
  }
  return best?.name ?? null;
}

/** How the learner did on Finn's mistakes, in a few words for the end screen ("You caught 2 of Finn's 3 mix-ups"), or ''. */
export function finnScore(finn: ReadonlyMap<number, FinnResult>): string {
  const all = [...finn.values()].filter((r) => r.kind !== 'other');   // (in their own words: the professor judged it, the page didn't)
  const caught = all.filter((r) => r.kind === 'caught').length;
  if (!all.length) return '';
  const mate = CLASSMATE_NAME;
  if (caught === all.length) return all.length === 1 ? t("You caught {mate}'s mix-up.", { mate }) : all.length === 2 ? t("You caught both of {mate}'s mix-ups.", { mate }) : t("You caught all {n} of {mate}'s mix-ups.", { n: all.length, mate });
  return caught ? t("You caught {n} of {mate}'s {of} mix-ups.", { n: caught, mate, of: all.length }) : '';
}

/**
 * The end of the recap: the learner's name, how they did on Finn's mistakes,
 * what to look at again, and the right fact for a mistake they believed.
 */
export function personalRecap(name: string, hardest: string | null, finn: ReadonlyMap<number, FinnResult> = new Map()): string {
  const results = [...finn.values()].filter((r) => r.kind !== 'other');
  const missed = results.filter((r) => r.kind === 'fooled' || r.kind === 'unsure');
  const caught = results.length - missed.length;
  const bits: string[] = [];
  bits.push(name ? `Nice work today, ${name}!` : '');
  if (results.length && !missed.length) bits.push(results.length === 1 ? `You caught ${CLASSMATE_NAME}'s mix-up, too. Sharp eyes!` : `And you caught every one of ${CLASSMATE_NAME}'s mix-ups. Sharp eyes!`);
  else if (caught) bits.push(`You caught ${caught} of ${CLASSMATE_NAME}'s ${results.length} mix-ups.`);
  if (hardest) bits.push(`${hardest} was the trickiest part${name ? ' for you' : ''}, so that's a great one to look at again.`);
  // One reminder (the first mistake they believed), in the professor's words: "Remember: <what's right>"
  const fact = missed[0]?.truth.trim().replace(/\s+/g, ' ');
  if (fact) bits.push(`And remember: ${/[.!?]$/.test(fact) ? fact : `${fact}.`}`);
  if (name && bits.length === 1) bits.push('You stuck with it the whole way.');
  return bits.filter(Boolean).join(' ');
}
