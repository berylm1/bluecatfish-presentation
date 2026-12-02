// Shared by the browser and the server (no server-only imports here)
export interface LessonInfo { id: string; title: string }

/** The lesson the home page's Start button plays. */
export const DEFAULT_LESSON: LessonInfo = { id: 'blue-catfish', title: 'Blue Catfish' };

/** Lessons with an AI lesson to fall back on (AI decks for new lessons come in step 5). */
export const HAS_AI_LESSON = new Set([DEFAULT_LESSON.id]);

/**
 * A new lesson's id, from its name: lowercase words joined by dashes, not one already taken. Never one the site keeps
 * for the blue catfish lesson's own family (blue-catfish…, its study copies) or the sample: a lesson called
 * "Blue Catfish (Spanish)" is "lesson-blue-catfish-spanish". (Was: it became blue-catfish-spanish, and was treated as
 * the blue catfish lesson: left off the Presentations page, open before it was published, no Larger text.)
 */
export function newLessonId(title: string, taken: Set<string>): string {
  let base = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'lesson';
  if (/^blue-catfish/.test(base) || base === 'sample') base = `lesson-${base}`.slice(0, 57);
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  return id;
}
