/*
 * Slides brought in from PowerPoint (app/api/editor/import-slides): a body text box often keeps its layout's whole width
 * while a picture was put on one side of it, so the two overlap (the editor's "to check"). The text box is made to sit
 * beside the picture (or above or below it, when there's no room at the side). Titles are left as they are.
 * Boxes in % of the slide, as the lesson's elements.
 */
export type Box = { x: number; y: number; w: number; h: number };

const GAP = 2;        // % between them
const MIN_W = 25;     // a text box narrower than this isn't worth it: above or below instead
const MIN_H = 10;

const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/** The text box moved clear of each picture it overlaps (by more than a sliver), or as it was */
export function besidePictures<T extends Box>(text: T, pictures: Box[]): T {
  let t = { ...text };
  for (const pic of pictures) {
    const o = overlap(t, pic);
    if (o <= 0.1 * Math.min(t.w * t.h, pic.w * pic.h)) continue;
    const right = pic.x + pic.w / 2 >= t.x + t.w / 2;
    // at the side: the picture on the right, the text stops before it; on the left, the text starts after it
    const sideW = right ? pic.x - GAP - t.x : t.x + t.w - (pic.x + pic.w + GAP);
    if (sideW >= MIN_W) { t = right ? { ...t, w: sideW } : { ...t, x: pic.x + pic.w + GAP, w: sideW }; continue; }
    // above or below it
    const below = pic.y + pic.h / 2 >= t.y + t.h / 2;
    const sideH = below ? pic.y - GAP - t.y : t.y + t.h - (pic.y + pic.h + GAP);
    if (sideH >= MIN_H) t = below ? { ...t, h: sideH } : { ...t, y: pic.y + pic.h + GAP, h: sideH };
  }
  const r = (v: number) => Math.round(v * 10) / 10;
  return { ...t, x: r(t.x), y: r(t.y), w: r(t.w), h: r(t.h) };
}
