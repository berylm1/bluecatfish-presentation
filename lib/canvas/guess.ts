import type { Deck, Slide, SlideElement } from './types';
import { startsTopic } from './intro';
import { spokenText, speakingOrder } from './queue';
import { fingerprint } from './aiFields';
import { featureOn } from './profile';
import { GUESS_FIRST } from '@/lib/settings';

/*
 * Guess first (GUESS_FIRST, lib/settings.ts): before a topic, the professor asks for a guess at something it's about to
 * teach; when its answer has been said, "Remember your guess?". No score. The question is kept on the topic's first slide
 * (Slide.guess), written by the AI on save (writeGuess, prepare.ts), and changed or switched off in the editor.
 */

/** Does this lesson have it? (off for Blue Catfish unless switched on there) */
export const guessesFirst = (deck: Pick<Deck, 'lessonId' | 'profile'>) => GUESS_FIRST && featureOn(deck.profile ?? {}, 'guessFirst', deck.lessonId);

/** The slides of the topic that starts on slide i */
export function topicSlides(slides: Slide[], i: number): Slide[] {
  let end = i + 1;
  while (end < slides.length && !startsTopic(slides, end)) end++;
  return slides.slice(i, end);
}

/** The boxes that could say the answer: spoken, and not a hands-on box (the learner is busy with it) */
export const guessBoxes = (slides: Slide[], i: number): { slide: Slide; el: SlideElement }[] =>
  topicSlides(slides, i).flatMap((slide) => speakingOrder(slide).filter((el) => el.type !== 'activity' && !!spokenText(el).trim()).map((el) => ({ slide, el })));

/** What a guess is written from: the topic, and what its boxes say */
export const guessBasis = (slides: Slide[], i: number) =>
  `${slides[i]?.topic?.trim() ?? ''}|${guessBoxes(slides, i).map(({ slide, el }) => `${slide.id}:${el.id}:${spokenText(el)}`).join('|')}`;

/** Does the topic starting on slide i need its guess written (or written again: the topic changed since the AI wrote it)? */
export function needsGuess(deck: Deck, i: number): boolean {
  const s = deck.slides[i];
  if (!s || s.guess?.off || !guessesFirst(deck) || !startsTopic(deck.slides, i) || !guessBoxes(deck.slides, i).length) return false;
  if (!s.guess?.ask?.trim() && !s.guess?.byAI) return true;
  return !!s.guess?.byAI && s.guess.from !== fingerprint(guessBasis(deck.slides, i));
}

export type ReadyGuess = { slideId: string; ask: string; answer: string; ideas: string[]; at: string };
/** The topic's guess, ready to ask: null when it has none (or it's half made). `at`: the box after which its answer is known ("slide:box") */
export function guessFor(slides: Slide[], i: number): ReadyGuess | null {
  const s = slides[i], g = s?.guess;
  const ask = g?.ask?.trim(), answer = g?.answer?.trim();
  if (!g || g.off || !ask || !answer || !startsTopic(slides, i)) return null;
  const boxes = guessBoxes(slides, i);
  const at = boxes.find(({ slide, el }) => slide.id === g.slide && el.id === g.box) ?? boxes[boxes.length - 1];   // (its box is gone: the topic's last)
  if (!at) return null;
  const others = (g.others ?? []).map((o) => o.trim()).filter((o) => o && o.toLowerCase() !== answer.toLowerCase());
  // the answer among the ideas, at a place that differs from topic to topic (the same each time for one)
  const ideas = [...others];
  if (others.length) ideas.splice(parseInt(fingerprint(ask).replace(/\D/g, '').slice(-4) || '0', 10) % (others.length + 1), 0, answer);
  return { slideId: s.id, ask, answer, ideas, at: `${at.slide.id}:${at.el.id}` };
}
