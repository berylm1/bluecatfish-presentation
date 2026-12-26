import type { DiagramElement } from './types';

export type GraphPoint = DiagramElement['items'][number] & { x: number; y: number };
const plain = (p: GraphPoint) => !p.label || p.label === `(${p.x}, ${p.y})`;

/**
 * A graph's lines: by each point's "line"; or, with none named, a new line each time x goes back (two lines listed one
 * after the other: "A" from 0 to 3, then "B" from 0 to 3), named by its first point if that has a name.
 */
export function graphLines(el: DiagramElement): { pts: GraphPoint[]; lines: { name: string; pts: GraphPoint[] }[]; plain: (p: GraphPoint) => boolean } {
  const pts = el.items.filter((it) => it.x !== undefined && it.value !== undefined).map((it) => ({ ...it, x: it.x!, y: it.value! }));
  const lines: { name: string; pts: GraphPoint[] }[] = [];
  if (pts.some((p) => p.line)) {
    for (const p of pts) { const name = p.line ?? ''; (lines.find((l) => l.name === name) ?? lines[lines.push({ name, pts: [] }) - 1]).pts.push(p); }
  } else {
    for (const [i, p] of pts.entries()) {
      if (i === 0 || (el.connect && p.x < pts[i - 1].x)) lines.push({ name: '', pts: [] });
      lines[lines.length - 1].pts.push(p);
    }
    if (lines.length > 1) for (const l of lines) if (!plain(l.pts[0])) l.name = l.pts[0].label;
  }
  return { pts, lines, plain };
}
