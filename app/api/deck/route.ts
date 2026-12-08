import { NextResponse } from 'next/server';
import { isLessonId, readDeck } from '@/lib/canvas/store';
import { STUDY_LESSON } from '@/lib/study/content';
import { studyDeck } from '@/lib/study/version';
import { editorOf, rateLimit } from '@/lib/rateLimit';
import { publicProfile } from '@/lib/canvas/lessonProfiles';

export const dynamic = 'force-dynamic';

// Public: GET ?lesson= → the published (live) deck; with none, the AI-made
// canvas deck; with neither, null (the presentation then uses the old AI lesson).
export async function GET(req: Request) {
  const limited = await rateLimit(req, 'deck');
  if (limited) return limited;
  const lesson = new URL(req.url).searchParams.get('lesson');
  if (!isLessonId(lesson)) return NextResponse.json({ error: 'Bad lesson' }, { status: 400 });
  // A study (&study=<their id>, or 1 / 2, the study, before they have one): the saved version it's frozen to (lib/study/version.ts)
  const study = new URL(req.url).searchParams.get('study');
  if (study && lesson === STUDY_LESSON) {
    // (1 or 2: which study, before they have a row; else their row's id)
    const frozen = await (study === '1' || study === '2' ? studyDeck(null, study === '2' ? 2 : 1) : studyDeck(study)).catch(() => null);
    if (frozen?.deck) return NextResponse.json({ deck: frozen.deck, source: 'study', version: frozen.version }, { headers: { 'Cache-Control': 'no-store' } });
  }
  // (a lesson taken off the site, or one nobody can open yet: nothing, unless an editor is asking)
  if (!(await publicProfile(lesson)) && !(await editorOf(req))) return NextResponse.json({ deck: null, source: 'ai' }, { headers: { 'Cache-Control': 'no-store' } });
  const live = await readDeck(lesson, 'live');
  const deck = live?.slides?.length ? live : await readDeck(lesson, 'ai');
  return NextResponse.json({ deck: deck?.slides?.length ? deck : null, source: deck === live ? 'live' : 'ai' }, { headers: { 'Cache-Control': 'no-store' } });
}
