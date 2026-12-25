import { csvCell } from '@/lib/csv';
import type { SlideStats } from '@/lib/canvas/slideStats';
import type { QuestionGroup } from '@/lib/canvas/askedQuestions';
import type { IdeaScore } from '@/lib/canvas/quizIdeas';

/*
 * How learners did, in the slide editor: what's shared by the window (LearnersView.tsx) and the marks on the slide list
 * (SlideList.tsx). The numbers: /api/editor/slide-stats, /questions and /quiz-ideas.
 */

/** The quiz, idea by idea (app/api/editor/quiz-ideas) */
export type QuizIdeasData = { ideas: IdeaScore[]; answers: number; by: 'ideas' | 'topics'; quizOn?: boolean; error?: string } | 'loading';
/** What learners asked (app/api/editor/questions): the groups, and how many different learners make one */
export type AskedData = { groups: QuestionGroup[]; min: number; error?: string } | 'loading';

export const MIN_LEARNERS = 3;   // fewer than this and a percentage means little

/** How bad a share is, the same everywhere: look at it, keep an eye on it, fine, or too few to say */
export type Tone = 'bad' | 'warn' | 'ok' | 'few';
export const TONE: Record<Tone, string> = { bad: 'bg-red-600 text-white', warn: 'bg-amber-300 text-slate-950', ok: 'bg-emerald-200 text-emerald-950', few: 'bg-slate-300 text-slate-900' };
/** A share of learners who struggled, skipped or needed help (0–1) */
export const toneOf = (share: number, learners: number): Tone => (learners < MIN_LEARNERS ? 'few' : share >= 0.35 ? 'bad' : share >= 0.15 ? 'warn' : 'ok');
/** The quiz on one idea: under half right, under three quarters, or fine */
export const quizTone = (s: IdeaScore): Tone => { const p = s.right / Math.max(1, s.answers); return s.learners < MIN_LEARNERS ? 'few' : p < 0.5 ? 'bad' : p < 0.75 ? 'warn' : 'ok'; };
/** Share of learners who skipped or needed help with a hands-on box: what puts a box at the top of the list. */
export const trouble = (h: NonNullable<SlideStats['handsOn']>) => (h.started ? Math.min(1, (h.skipped + h.hints + h.steppedIn) / h.started) : 0);

/** The mark on a slide in the list */
export function heatTone(s: SlideStats | undefined): { cls: string; label: string } | null {
  if (!s || s.learners === 0) return null;
  const tone = toneOf(s.share, s.learners);
  if (tone === 'ok') return null;   // (only what's worth a look is marked)
  return { cls: TONE[tone], label: tone === 'few' ? `${s.learners} learner${s.learners === 1 ? '' : 's'}` : `${Math.round(s.share * 100)}% stuck` };
}

export function heatTitle(s: SlideStats): string {
  return `${s.struggled} of ${s.learners} learner${s.learners === 1 ? '' : 's'} got stuck on this slide`;
}

/** Every slide's numbers as a CSV file (opens in any spreadsheet). */
export function downloadCsv(all: Record<string, SlideStats>, slides: { id: string; topic?: string }[], days: number) {
  // (words learners typed end up in here: lib/csv.ts keeps a formula from running)
  const cell = csvCell;
  const head = ['Slide', 'Topic', 'Learners', 'Struggled', 'Struggled %', 'Average seconds', 'I am lost', 'Simpler please', 'Repeats', 'Questions', 'Puzzled faces', 'Looked away',
    'Self-check got it', 'Self-check kind of', 'Self-check lost', 'Hands-on started', 'Hands-on done', 'Hands-on skipped', 'Hands-on wrong moves', 'Hands-on average seconds', 'Wrong answers'];
  const rows = slides.map((s, i) => {
    const st = all[s.id], h = st?.handsOn;
    return [i + 1, s.topic ?? '', st?.learners ?? 0, st?.struggled ?? 0, st ? Math.round(st.share * 100) : 0, st?.avgSeconds, st?.lostClicks ?? 0, st?.simpler ?? 0, st?.repeats ?? 0, st?.questions ?? 0, st?.puzzledFace ?? 0, st?.away ?? 0,
      st?.selfCheck.got ?? 0, st?.selfCheck.kind ?? 0, st?.selfCheck.lost ?? 0, h?.started ?? '', h?.done ?? '', h?.skipped ?? '', h?.wrong ?? '', h?.avgSeconds ?? '',
      (h?.wrongAnswers ?? []).map((w) => `${w.question}: ${w.answers.map(([a, n]) => `${a} (${n})`).join(', ')}`).join(' | ')];
  });
  const csv = '\uFEFF' + [head, ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = `lesson-results-last-${days}-days.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
