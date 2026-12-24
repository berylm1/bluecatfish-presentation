import type { Deck } from '@/lib/canvas/types';
import type { ClassmateId } from '@/lib/classmates';
import { studyLesson } from '@/lib/study/client';
import type { SavedMeter } from '@/lib/confusion';
import type { FinnResult } from '@/lib/lesson/types';

/*
 * Continue where you left off: reading and checking what this browser kept.
 */

/*
 * Continue where you left off: the slide a learner got to, kept in this
 * browser (per lesson) so closing the tab doesn't mean starting over. Also
 * how they did on Finn's mistakes (for the ending) and the topics Finn
 * already asked about. Never for editor previews; cleared at the end.
 */
export const PROGRESS_DAYS = 14;   // older than this: start fresh
export type Progress = { slideId: string; at: number; finn: [number, FinnResult][]; asked: number[]; mates?: MatesMemory; meter?: SavedMeter };
/** What the classmates remember (picked up with "Continue where you left off"; was: forgotten, so who spoke and what was hard started over) */
export type MatesMemory = { who: ClassmateId[]; mixUp: number; struggles: [number, string[]][]; mid: number[]; shaky: number[]; carried: number[]; used?: number[] };
// (in the study: its own, so a lesson someone went through before isn't picked up again)
export const progressKey = (lessonId: string) => {
  const s = studyLesson();
  // (the static version, ?mode=static, keeps its own place: it doesn't pick up where the adaptive one stopped)
  let mode = '';
  try { mode = !s && new URLSearchParams(window.location.search).get('mode') === 'static' ? ':static' : ''; } catch { /* fine */ }
  return `lessonProgress:${lessonId}${s ? `:study:${s.id}` : ''}${mode}`;
};
export function readProgress(deck: Deck): (Progress & { index: number }) | null {
  try {
    const p = JSON.parse(localStorage.getItem(progressKey(deck.lessonId)) ?? 'null') as Progress | null;
    if (!p || typeof p.slideId !== 'string' || Date.now() - p.at > PROGRESS_DAYS * 86_400_000) return null;
    // by id: if the lesson was edited since, the same slide wherever it is now (gone: start fresh)
    const index = deck.slides.findIndex((s) => s.id === p.slideId);
    // (what comes back from storage is checked: a broken or edited entry can't break the lesson)
    const KINDS = ['caught', 'fooled', 'unsure', 'other'];
    const finn = (Array.isArray(p.finn) ? p.finn : []).filter((e): e is [number, FinnResult] =>
      Array.isArray(e) && Number.isInteger(e[0]) && KINDS.includes(e[1]?.kind) && typeof e[1]?.truth === 'string')
      .map(([t, r]) => [t, { kind: r.kind, truth: r.truth.slice(0, 300) }] as [number, FinnResult]);
    const asked = (Array.isArray(p.asked) ? p.asked : []).filter((t) => Number.isInteger(t));
    const m = p.mates;
    const ints = (v: unknown) => (Array.isArray(v) ? v.filter((t) => Number.isInteger(t)).slice(0, 100) as number[] : []);
    const mates: MatesMemory | undefined = m && typeof m === 'object' ? {
      who: (Array.isArray(m.who) ? m.who : []).filter((w): w is ClassmateId => w === 'maya' || w === 'finn' || w === 'leo').slice(-100),
      mixUp: Number.isInteger(m.mixUp) ? m.mixUp : -2,
      struggles: (Array.isArray(m.struggles) ? m.struggles : []).filter((e): e is [number, string[]] => Array.isArray(e) && Number.isInteger(e[0]) && Array.isArray(e[1]))
        .slice(0, 100).map(([t, l]) => [t, l.filter((x) => typeof x === 'string').slice(0, 6).map((x) => x.slice(0, 200))]),
      mid: ints(m.mid), shaky: ints(m.shaky), carried: ints(m.carried), used: ints(m.used),
    } : undefined;
    // (the confusion meter checks its own: ConfusionMeter.restore)
    return index > 0 ? { slideId: p.slideId, at: p.at, finn, asked, index, mates, meter: p.meter } : null;
  } catch {
    return null;
  }
}
