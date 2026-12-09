/*
 * The end-of-lesson quiz, idea by idea, for the editor's Learner stats: which of the lesson's ideas learners still get
 * wrong after the lesson. From the learner data already kept (tutor_decision events, action quiz_answer: the question's
 * first 120 characters and whether it was right); app/api/editor/quiz-ideas matches each quiz question to an idea (the
 * lesson's concept map, else its topics) with the AI, once for the same questions. This file is the plain part.
 */

/** One quiz answer from the events */
export type QuizAnswer = { session: string; q: string; right: boolean };

/** How the quiz went for one idea */
export type IdeaScore = {
  /** The idea's id (a concept's, or "topic-<n>") */
  id: string;
  name: string;
  /** The slide that teaches it (its id), to jump to */
  slide: string;
  answers: number;
  right: number;
  learners: number;
  /** Its questions, worst first: [question, right, answers] */
  questions: [string, number, number][];
};

/** Quiz answers from the events: one per learner and question (their first: a second go after seeing the answer isn't counted) */
export function quizAnswers(rows: { session_id: string; event_type: string; value: Record<string, unknown> | null }[]): QuizAnswer[] {
  const seen = new Set<string>();
  const out: QuizAnswer[] = [];
  // (rows come newest first: oldest first here, so a learner's first answer is the one kept)
  for (const r of [...rows].reverse()) {
    const v = r.value ?? {};
    if (r.event_type !== 'tutor_decision' || v.action !== 'quiz_answer' || typeof v.q !== 'string' || typeof v.right !== 'boolean') continue;
    const q = v.q.replace(/\s+/g, ' ').trim().slice(0, 120);
    const id = `${r.session_id}|${q}`;
    if (!q || seen.has(id)) continue;
    seen.add(id);
    out.push({ session: r.session_id, q, right: v.right });
  }
  return out;
}

/** The quiz question a recorded answer is for (recorded: its first 120 characters) */
export const quizKey = (q: string) => q.replace(/\s+/g, ' ').trim().slice(0, 120);

/**
 * The scores, idea by idea, weakest first: `ideaOf` says which idea each question (by quizKey) is about; a question
 * it doesn't place is left out. An idea nobody answered a question on is left out.
 */
export function ideaScores(answers: QuizAnswer[], ideas: { id: string; name: string; slide: string }[], ideaOf: Record<string, string>): IdeaScore[] {
  const byId = new Map(ideas.map((i) => [i.id, i]));
  const out = new Map<string, IdeaScore & { who: Set<string>; qs: Map<string, [number, number]> }>();
  for (const a of answers) {
    const idea = byId.get(ideaOf[a.q] ?? '');
    if (!idea) continue;
    const s = out.get(idea.id) ?? out.set(idea.id, { ...idea, answers: 0, right: 0, learners: 0, questions: [], who: new Set(), qs: new Map() }).get(idea.id)!;
    s.answers++;
    if (a.right) s.right++;
    s.who.add(a.session);
    const q = s.qs.get(a.q) ?? [0, 0];
    s.qs.set(a.q, [q[0] + (a.right ? 1 : 0), q[1] + 1]);
  }
  return [...out.values()].map(({ who, qs, ...s }) => ({
    ...s, learners: who.size,
    questions: [...qs].map(([q, [r, n]]) => [q, r, n] as [string, number, number]).sort((a, b) => a[1] / a[2] - b[1] / b[2]),
  })).sort((a, b) => a.right / a.answers - b.right / b.answers || b.answers - a.answers);
}
