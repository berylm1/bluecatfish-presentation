// The colours the charts, diagrams and hands-on boxes are drawn in, in order (the first column, group or bar is the
// first colour…). A box can have its own (el.colors, the editor's "Colours"): any it doesn't set are these.
export const PALETTE = ['#2563eb', '#f97316', '#16a34a', '#a855f7', '#e11d48', '#0891b2', '#ca8a04', '#475569'];

const HEX = /^#[0-9a-f]{6}$/i;

/** The colour for the i-th part of this box: the box's own for it (the editor's Colours), else the part's own
 *  (an item's or bar's `color`), else the usual one */
export function colorAt(el: { colors?: string[] } | null | undefined, i: number, part?: string): string {
  const own = el?.colors?.[i];
  return own && HEX.test(own) ? own : part ?? PALETTE[((i % PALETTE.length) + PALETTE.length) % PALETTE.length];
}
