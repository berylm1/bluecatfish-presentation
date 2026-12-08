import { NextResponse } from 'next/server';
import { listLessons, readDeck } from '@/lib/canvas/store';
import { profileOf } from '@/lib/canvas/profile';
import { coverOf } from '@/lib/canvas/cover';
import { rateLimit } from '@/lib/rateLimit';
import { publicProfile } from '@/lib/canvas/lessonProfiles';

export const dynamic = 'force-dynamic';

// Public: GET → the published lessons, for the Presentations page (app/page.tsx): each one's name, its one line, its
// teacher, who it's for, and its cover (lib/canvas/cover.ts), the picture on its card. A lesson is here once it's
// published (it has a live deck) and until it's taken down: drafts and AI-made lessons nobody published aren't.
// (The study's own copies of the blue catfish lesson, and the sample, aren't lessons of their own.)
export async function GET(req: Request) {
  const limited = await rateLimit(req, 'deck');
  if (limited) return limited;
  const lessons = (await listLessons()).filter((l) => !/^blue-catfish-/.test(l.id) && l.id !== 'sample');
  // (Blue Catfish is always there: its AI-made lesson if it has no published one)
  const decks = await Promise.all(lessons.map(async (l) => (await readDeck(l.id, 'live').catch(() => null))
    ?? (l.id === 'blue-catfish' ? await readDeck(l.id, 'ai').catch(() => null) : null)));
  // (one taken off the site isn't listed, whatever's stored)
  const open = await Promise.all(lessons.map((l) => publicProfile(l.id).then(Boolean).catch(() => false)));
  const out = lessons.flatMap((l, i) => {
    const deck = decks[i];
    if (!deck?.slides?.length || !open[i]) return [];
    const p = profileOf({ ...deck, lessonId: l.id });
    return [{
      id: l.id,
      title: p.title || deck.title || l.title,
      pitch: p.pitch,
      subject: p.subject,
      ages: p.ageMax >= 99 ? `${p.ageMin}+` : `${p.ageMin}–${p.ageMax}`,
      teacher: p.teacher.name,
      slides: deck.slides.length,
      publishedAt: deck.updatedAt ?? null,
      cover: coverOf({ ...deck, lessonId: l.id }),
    }];
  });
  // Blue Catfish first, then the newest
  out.sort((a, b) => (a.id === 'blue-catfish' ? -1 : b.id === 'blue-catfish' ? 1 : String(b.publishedAt).localeCompare(String(a.publishedAt))));
  return NextResponse.json({ lessons: out }, { headers: { 'Cache-Control': 'public, max-age=30, s-maxage=60, stale-while-revalidate=300' } });
}
