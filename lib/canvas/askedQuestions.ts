/*
 * What learners asked, slide by slide, for the editor's Learner stats: the same question asked by several learners
 * (in their own words) is a sign the slide doesn't explain something. The questions are the learner data that's already
 * kept (the events table: tutor_question, with value.lesson, value.slide and value.question); nothing new is stored
 * per slide. app/api/editor/questions groups same-meaning questions with the AI; this file is the plain part
 * (the browser and the tests use it too).
 *
 * A group is shown once QUESTION_GROUP_MIN different learners asked it (lib/settings.ts): one learner asking three
 * times is one learner. "Dismiss" and "Suggest a fix" put its questions in the lesson's Deck.questionsHandled, so
 * they don't count again; the group comes back only if enough learners ask it again afterwards.
 */

/** One learner's question on one slide */
export type Asked = { session: string; slide: string; question: string };

/** Same-meaning questions on one slide */
export type QuestionGroup = {
  slide: string;
  /** What it's about, in a few words ("what “average speed” means") */
  label: string;
  /** How many different learners asked it */
  learners: number;
  /** A few of the questions as they were asked */
  examples: string[];
  /** All its questions, as kept in Deck.questionsHandled (questionKey) */
  keys: string[];
};

/** A question as compared and kept: lower case, no punctuation or extra spaces, any alphabet */
export function questionKey(q: string): string {
  return q.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().slice(0, 200);
}

/**
 * The learners' own questions from the events (not a classmate's: those carry `asker`), one per learner, slide and
 * question; questions already handled left out.
 */
export function learnerQuestions(rows: { session_id: string; event_type: string; value: Record<string, unknown> | null }[], handled: Iterable<string> = []): Asked[] {
  const done = new Set(handled);
  const seen = new Set<string>();
  const out: Asked[] = [];
  for (const r of rows) {
    if (r.event_type !== 'tutor_question') continue;
    const v = r.value ?? {};
    if (v.asker) continue;
    const slide = typeof v.slide === 'string' ? v.slide.slice(0, 80) : '';
    const question = typeof v.question === 'string' ? v.question.replace(/\s+/g, ' ').trim().slice(0, 300) : '';
    const key = questionKey(question);
    if (!slide || key.length < 3 || done.has(key)) continue;
    const id = `${r.session_id}|${slide}|${key}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ session: r.session_id, slide, question });
  }
  return out;
}

/** The slides worth grouping: those where at least `min` different learners asked anything */
export function bySlide(asked: Asked[], min: number): Map<string, Asked[]> {
  const all = new Map<string, Asked[]>();
  for (const a of asked) (all.get(a.slide) ?? all.set(a.slide, []).get(a.slide)!).push(a);
  for (const [slide, list] of all) if (new Set(list.map((a) => a.session)).size < min) all.delete(slide);
  return all;
}

/**
 * The groups, from how the questions were grouped (each group: its label and the questions' positions in `list`),
 * those asked by at least `min` different learners, most first. A position out of range, or used twice, is ignored.
 */
export function groupsOf(slide: string, list: Asked[], clusters: { label: string; items: number[] }[], min: number): QuestionGroup[] {
  const used = new Set<number>();
  const out: QuestionGroup[] = [];
  for (const c of clusters) {
    const items = c.items.filter((i) => Number.isInteger(i) && i >= 0 && i < list.length && !used.has(i));
    items.forEach((i) => used.add(i));
    const qs = items.map((i) => list[i]);
    const learners = new Set(qs.map((a) => a.session)).size;
    if (learners < min) continue;
    out.push({
      slide, learners,
      label: c.label.replace(/\s+/g, ' ').trim().slice(0, 120) || qs[0].question.slice(0, 120),
      examples: [...new Set(qs.map((a) => a.question))].slice(0, 4),
      keys: [...new Set(qs.map((a) => questionKey(a.question)))],
    });
  }
  return out.sort((a, b) => b.learners - a.learners);
}

/** Without the AI: the same words count as the same question */
export function sameWords(list: Asked[]): { label: string; items: number[] }[] {
  const m = new Map<string, number[]>();
  list.forEach((a, i) => { const k = questionKey(a.question); (m.get(k) ?? m.set(k, []).get(k)!).push(i); });
  return [...m.values()].map((items) => ({ label: list[items[0]].question, items }));
}
