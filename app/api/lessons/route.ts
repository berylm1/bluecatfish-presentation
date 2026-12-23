import { NextResponse } from 'next/server';
import { publishedLessons } from '@/lib/canvas/publishedLessons';
import { rateLimit } from '@/lib/rateLimit';

export const dynamic = 'force-dynamic';

// Public: GET → the published lessons (lib/canvas/publishedLessons.ts). The Presentations page comes with them already
// in it (app/page.tsx); it asks here only when it couldn't be made with them, or on "Try again".
export async function GET(req: Request) {
  const limited = await rateLimit(req, 'deck');
  if (limited) return limited;
  return NextResponse.json({ lessons: await publishedLessons() }, { headers: { 'Cache-Control': 'public, max-age=30, s-maxage=60, stale-while-revalidate=300' } });
}
