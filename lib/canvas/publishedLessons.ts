import { coverOf } from './cover';
import { profileOf } from './profile';
import { listLessons, readDeck } from './store';
import type { Slide } from './types';

/** A published lesson, as the Presentations page shows it (components/home/Presentations.tsx) */
export type LessonCard = { id: string; title: string; pitch: string; subject: string; ages: string; teacher: string; slides: number; publishedAt: string | null; cover: Slide };

/**
 * The published lessons, for the Presentations page (server only): each one's name, its one line, its teacher, who it's
 * for, and its cover (lib/canvas/cover.ts), the picture on its card. A lesson is here once it's published (it has a live
 * deck) and until it's taken down: drafts and AI-made lessons nobody published aren't.
 * (The study's own copies of the blue catfish lesson, and the sample, aren't lessons of their own.)
 */
export async function publishedLessons(): Promise<LessonCard[]> {
  const lessons = (await listLessons()).filter((l) => !/^blue-catfish-/.test(l.id) && l.id !== 'sample');
  const cards = await Promise.all(lessons.map(async (l): Promise<LessonCard | null> => {
    const main = l.id === 'blue-catfish';
    // (the draft: read only for "taken off the site", and only for a lesson that has a published deck. Was: every
    // lesson's three decks, some of them twice, for a list that shows two)
    const deck = (await readDeck(l.id, 'live').catch(() => null))
      // (Blue Catfish is always there: its AI-made lesson if it has no published one)
      ?? (main ? await readDeck(l.id, 'ai').catch(() => null) : null);
    if (!deck?.slides?.length) return null;
    if (!main && (await readDeck(l.id, 'draft').catch(() => null))?.closed) return null;
    const p = profileOf({ ...deck, lessonId: l.id });
    return {
      id: l.id,
      title: p.title || deck.title || l.title,
      pitch: p.pitch,
      subject: p.subject,
      ages: p.ageMax >= 99 ? `${p.ageMin}+` : `${p.ageMin}–${p.ageMax}`,
      teacher: p.teacher.name,
      slides: deck.slides.length,
      publishedAt: deck.updatedAt ?? null,
      cover: coverOf({ ...deck, lessonId: l.id }),
    };
  }));
  // Blue Catfish first, then the newest
  return cards.filter((c): c is LessonCard => !!c)
    .sort((a, b) => (a.id === 'blue-catfish' ? -1 : b.id === 'blue-catfish' ? 1 : String(b.publishedAt).localeCompare(String(a.publishedAt))));
}
