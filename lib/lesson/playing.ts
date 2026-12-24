import { splitSentences } from '@/components/canvas/useDeckPlayer';
import type { ChatEntry, Speaker } from '@/components/canvas/ClassChat';
import { speakingOrder, spokenText } from '@/lib/canvas/queue';
import type { Slide } from '@/lib/canvas/types';
import { currentAudio } from '@/lib/canvas/aiFields';

/*
 * Small helpers for the running lesson.
 */

export const SPEAKING: string[] = ['playing', 'loading', 'finishing', 'waiting'];

/**
 * How often the classmates join in, from how often the learner asks (questions per topic so far this
 * lesson): a learner who rarely asks gets them at every topic's end, and two questions after one of
 * theirs; one who asks a lot, every third topic and one question after (a boost, not a crowd: was 3/2/1).
 * (learner_state: questions, classmate_turns)
 */
export function classmateBudget(questions: number, topics: number): { every: number; followUps: number } {
  const rate = questions / Math.max(1, topics);
  if (rate < 0.5) return { every: 1, followUps: 2 };
  if (rate < 1.5) return { every: 2, followUps: 1 };
  return { every: 3, followUps: 1 };
}
/** The chat's latest slide entry, skipping the professor's own lines after it (its index, or -1) */
export function slideEntryAt(c: ChatEntry[]): number {
  let j = c.length - 1;
  while (j >= 0 && c[j].kind === 'line' && (c[j] as { who: Speaker }).who === 'professor') j--;
  return j >= 0 && c[j].kind === 'slide' ? j : -1;
}

/**
 * An answer slide's short version (SHORT_ANSWERS): its first speaking part in its plain words (1-2 sentences, with
 * their recording), else that part's first two sentences. null: nothing to say.
 */
export function shortAnswer(slide: Slide): { text: string; url?: string } | null {
  const el = speakingOrder(slide)[0];
  if (!el) return null;
  const plain = el.plain?.trim();
  if (plain) return { text: plain, url: currentAudio(el, 'plain') };
  const full = spokenText(el).trim();
  const two = splitSentences(full).slice(0, 2).join('').trim();
  return two && two.length < full.length ? { text: two } : { text: full, url: currentAudio(el, 'normal') };
}
