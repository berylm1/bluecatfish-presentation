import Presentations from '@/components/home/Presentations';
import { publishedLessons, type LessonCard } from '@/lib/canvas/publishedLessons';

// The home page, with its lessons already in it. Made ahead and kept: a visitor gets the finished page at once, and it's
// made again in the background when it's over a minute old, or straight away when a lesson is published or taken down
// (app/api/editor/publish). Was: an empty page that then asked for the list, a few seconds of grey boxes.
export const revalidate = 60;

export default async function Home() {
  let lessons: LessonCard[] | null = null;
  try { lessons = await publishedLessons(); } catch (e) { console.warn('The home page’s lessons:', e instanceof Error ? e.message : e); }
  if (!lessons?.length) {
    // (Blue Catfish is always on it, so an empty list means the stores couldn't be reached. While the site is being
    // built: the page asks for the list itself. After that: an error here keeps the last good page up)
    if (process.env.NEXT_PHASE !== 'phase-production-build' && process.env.NODE_ENV === 'production') throw new Error('No lessons could be read for the home page');
    lessons = null;
  }
  return <Presentations initial={lessons} />;
}
