import type { Deck, ImageElement, Slide, SlideElement } from './types';
import { profileOf, teacherPicture } from './profile';

/*
 * A lesson's cover: the slide people see first when they open the lesson (above its Start button), and the
 * picture on its card on the Presentations page (app/page.tsx). Edited in the editor like any slide ("Cover" at
 * the top of the slide list). A lesson nobody has made a cover for gets one from its details: the dark ocean
 * look, a picture, "A lesson with …", its name and its one line. (Blue Catfish's is what the home page was.)
 */

export const COVER_ID = 'cover';
export const OCEAN = '/canvas-sample/ocean.svg';

/** The lesson's cover: its own, or one made from its details */
export function coverOf(deck: Pick<Deck, 'lessonId' | 'title' | 'profile' | 'slides' | 'cover'>): Slide {
  // (one someone emptied stays empty: only "no cover at all" means the one made from the details)
  return deck.cover ?? defaultCover(deck);
}

/** A cover from the lesson's details (its first picture, else its teacher's) */
export function defaultCover(deck: Pick<Deck, 'lessonId' | 'title' | 'profile' | 'slides'>): Slide {
  const p = profileOf(deck);
  const blueCatfish = /^blue-catfish/.test(deck.lessonId);
  const firstPicture = deck.slides.flatMap((s) => s.elements).find((e): e is ImageElement => e.type === 'image' && !!e.src);
  const picture = blueCatfish ? '/canvas-sample/catfish.svg' : firstPicture?.src ?? (teacherPicture(p) || '');
  const round = !blueCatfish && !firstPicture && !!picture;   // (a teacher's picture: a small round one)
  const top = picture ? 0 : 14;
  const els: SlideElement[] = [];
  if (picture) {
    els.push(round
      ? { id: 'cover-picture', type: 'image', src: picture, alt: p.teacher.name, fit: 'cover', x: 43, y: 8, w: 14, h: 25, silent: true }
      : { id: 'cover-picture', type: 'image', src: picture, alt: blueCatfish ? 'A blue catfish' : firstPicture?.alt, fit: 'contain', x: 30, y: 4, w: 40, h: 36, silent: true });
  }
  els.push(
    { id: 'cover-teacher', type: 'text', text: `A LESSON WITH ${p.teacher.name.toUpperCase()}`, style: 'caption', color: '#67e8f9', align: 'center', bold: true, x: 10, y: 41 - top, w: 80, h: 6, silent: true },
    { id: 'cover-title', type: 'text', text: blueCatfish ? 'Meet the Blue Catfish' : p.title || deck.title, style: 'bigNumber', color: '#ffffff', align: 'center', x: 3, y: 47 - top, w: 94, h: 18, silent: true },
  );
  const line = blueCatfish ? 'A short, hands-on lesson about the giant fish that’s changing the Chesapeake Bay.' : p.pitch || (p.about ? `A short, hands-on lesson about ${p.about}.` : '');
  if (line) els.push({ id: 'cover-line', type: 'text', text: line, style: 'body', color: '#cbd5e1', align: 'center', x: 12, y: 67 - top, w: 76, h: 16, silent: true });
  return { id: COVER_ID, background: { color: '#0f172a', image: OCEAN }, elements: els };
}
