import type { SlideElement } from './types';
import { graphLines } from './graphLines';

/*
 * Laser tracing (LASER_TRACING, lib/settings.ts): on a drawing the lesson makes itself, the laser goes where the words
 * are. When the professor names a part, it runs along the line to it (a timeline, a graph) or round it (a step, a clock),
 * and a glowing tail shows the way it went. The parts are found in the spoken words (no AI), and where they are on the
 * screen comes from the drawing itself: each marks its parts with data-trace (LaserTrace.tsx measures them).
 */

/** A part of the drawing, and when it's said (0-1 of the clip) */
export type Stop = { key: string; at: number };

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Where a phrase is said, as whole words, from `from` on (-1: it isn't) */
function heardAt(text: string, phrase: string, from = 0): number {
  const p = phrase.trim();
  if (!p) return -1;
  // one letter ("A", a line's name): only as a name, never the word that starts a sentence ("A graph is…")
  const re = [...p].length === 1
    ? (/\p{L}/u.test(p) ? new RegExp(`(?<=[\\p{Ll},] )${esc(p)}(?![\\p{L}\\p{N}])`, 'gu') : null)
    : new RegExp(`(?<![\\p{L}\\p{N}])${esc(p).replace(/\s+/g, '\\s+')}(?![\\p{L}\\p{N}])`, 'giu');
  if (!re) return -1;
  re.lastIndex = from;
  return re.exec(text)?.index ?? -1;
}

type Part = { key: string; label: string; detail?: string };
const words = (s: string) => s.match(/[\p{L}\p{N}'’]+/gu) ?? [];

/** What to listen for, best first: its whole label, what it says under it, then a word only this part has */
function phrases(part: Part, others: Part[]): string[] {
  const taken = new Set(others.flatMap((o) => words(`${o.label} ${o.detail ?? ''}`)).map((w) => w.toLowerCase()));
  const own = (list: string[]) => list.filter((w) => !taken.has(w.toLowerCase())).sort((a, b) => b.length - a.length);
  return [
    part.label, part.detail ?? '',
    ...own(words(part.label).filter((w) => w.length >= 5)),
    ...own(words(part.detail ?? '').slice(1).filter((w) => w.length >= 4 && /^\p{Lu}/u.test(w))),   // (a name in it: "The Tale of Genji")
  ].filter((p) => p.trim());
}

function parts(el: SlideElement): Part[] {
  if (el.type === 'chart') return el.kind === 'pie' ? [] : el.bars.map((b, i) => ({ key: `${i}`, label: b.label }));
  if (el.type !== 'diagram') return [];
  switch (el.kind) {
    case 'steps': case 'cycle': case 'timeline': case 'sizes': case 'numberline': case 'clock': case 'shape':
      return el.items.map((it, i) => ({ key: `${i}`, label: it.label, detail: it.detail }));
    case 'compare':   // (each side of a row is a part)
      return el.items.flatMap((it, i) => [{ key: `${i}-0`, label: it.label }, ...(it.detail ? [{ key: `${i}-1`, label: it.detail }] : [])]);
    case 'table':
      return el.items.slice(1, 8).map((it, i) => ({ key: `${i + 1}`, label: it.label.split('|')[0].trim() }));
    case 'graph': {
      const { lines } = graphLines(el);
      return lines.length > 1 ? lines.map((l, k) => ({ key: `L${k}`, label: l.name })) : [];
    }
    default: return [];
  }
}

/** The parts of the drawing the words name, and when. None (or only one, where the way between them is the point): [] */
export function traceStops(el: SlideElement, spoken: string): Stop[] {
  const list = parts(el);
  const found: { key: string; i: number }[] = [];
  let after = 0;
  for (const part of list) {
    let i = -1;
    // (said after the part before it, if it is: a word like "clues" often comes up earlier in passing)
    for (const p of phrases(part, list.filter((o) => o !== part))) {
      i = heardAt(spoken, p, after);
      if (i < 0) i = heardAt(spoken, p);
      if (i >= 0) break;
    }
    if (i < 0) continue;
    found.push({ key: part.key, i });
    after = Math.max(after, i + 1);
  }
  if (found.length >= 2 || (found.length === 1 && el.type === 'diagram' && el.kind === 'shape')) {
    return found.sort((a, b) => a.i - b.i).map((f) => ({ key: f.key, at: f.i / spoken.length }));
  }
  // A line on its own, no point of it named: once along it, when the words turn to it
  const line = (el.type === 'chart' && el.kind === 'line' && el.bars.length > 1) || (el.type === 'diagram' && el.kind === 'graph' && !!el.connect && graphLines(el).lines.length === 1 && graphLines(el).pts.length > 1);
  if (!line || !spoken.trim()) return [];
  const said = spoken.search(/\b(follow\w*|lines?|curve|flat|steep\w*|slopes?|rises?|rose|climbs?|falls?|fell|grew|grows?|drop\w*)\b/i);
  return [{ key: 'L0', at: said >= 0 ? said / spoken.length : 0.3 }];
}

/* ------------------------------------------------------------ the way it goes */

export type Pt = { x: number; y: number };
/** From t0 to t1 (seconds) along these points; `draw`: it leaves its tail (not while it only moves over to the next part) */
export type Leg = { t0: number; t1: number; pts: Pt[]; draw: boolean };
/** A part, measured: the points round (or along) it, and those on the way to it from the part before */
export type Placed = { at: number; shape: Pt[]; way?: Pt[]; seconds: number;
  /** The way begins where it's drawn from, not where the last part's outline ended (a card's far corner) */
  apart?: boolean };

const EARLY = 0.2;     // a moment early, as a person points while saying it
export const REST = 4; // how long it stays after the last part (seconds)
const TAIL = 1.7;      // how much of its way shows behind it (seconds)

/** The laser's whole way, for a clip of `duration` seconds */
export function legsFor(placed: Placed[], duration: number): Leg[] {
  const legs: Leg[] = [];
  placed.forEach((p, k) => {
    const t = Math.max(0.1, p.at * duration - EARLY);
    const next = k + 1 < placed.length ? Math.max(0.1, placed[k + 1].at * duration - EARLY) : Infinity;
    const last = legs[legs.length - 1];
    if (last) {
      // on to this part, there as it's named
      const want = p.way ? Math.min(1.8, 0.9 + 0.35 * p.way.length) : 0.5;
      const t0 = Math.max(last.t1, t - want);
      if (t > t0) legs.push({ t0, t1: t, pts: [...(p.apart && p.way?.length ? [] : [last.pts[last.pts.length - 1]]), ...(p.way ?? []), p.shape[0]], draw: !!p.way });
    }
    const start = Math.max(t, legs[legs.length - 1]?.t1 ?? 0);
    legs.push({ t0: start, t1: Math.max(start, Math.min(start + p.seconds, next - 0.3)), pts: p.shape, draw: p.shape.length > 1 });
  });
  return legs;
}

/** The point `share` (0-1) of the way along, by length (`aspect`: the box's width over its height; points are % of it) */
export function along(pts: Pt[], share: number, aspect = 1): Pt {
  const p = part(pts, 0, share, aspect);
  return p[p.length - 1] ?? { x: 50, y: 50 };
}

/** The piece of a line between two shares of its length, every corner in between kept */
export function part(pts: Pt[], from: number, to: number, aspect = 1): Pt[] {
  if (pts.length < 2) return pts;
  const len = (a: Pt, b: Pt) => Math.hypot((b.x - a.x) * aspect, b.y - a.y);
  let total = 0;
  for (let i = 1; i < pts.length; i++) total += len(pts[i - 1], pts[i]);
  if (!total) return [pts[0]];
  const clamp = (v: number) => Math.min(1, Math.max(0, v)) * total;
  const a = clamp(from), b = Math.max(a, clamp(to));
  const at = (i: number, d: number, l: number): Pt => { const f = l ? d / l : 0; return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * f, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * f }; };
  const out: Pt[] = [];
  let done = 0;
  for (let i = 1; i < pts.length; i++) {
    const l = len(pts[i - 1], pts[i]), end = i === pts.length - 1 ? Infinity : done + l;
    if (!out.length && a <= end) out.push(at(i, Math.min(l, a - done), l));
    if (out.length) {
      if (b <= end) { out.push(at(i, Math.min(l, b - done), l)); break; }
      out.push(pts[i]);
    }
    done += l;
  }
  return out;
}

const ease = (f: number) => (f < 0.5 ? 2 * f * f : 1 - (-2 * f + 2) ** 2 / 2);
function legAt(legs: Leg[], t: number): Leg | null {
  let on: Leg | null = null;
  for (const l of legs) if (t >= l.t0) on = l; else break;
  return on;
}
const share = (l: Leg, t: number) => (l.t1 > l.t0 ? ease(Math.min(1, Math.max(0, (t - l.t0) / (l.t1 - l.t0)))) : 1);

/** Where the laser is at time t, and the way it just came (`still`: no movement, the whole part marked at once). null: it's off */
export function laserAt(legs: Leg[], t: number, aspect = 1, still = false): { dot: Pt; tail: Pt[][] } | null {
  const l = legAt(legs, t);
  if (!l) return null;
  const next = legs[legs.indexOf(l) + 1];
  if (t > l.t1 + REST && !(next && next.t0 - t < 0.3)) return null;   // (nothing to point at for a while)
  if (still) {
    const on = l.draw || l.pts.length === 1 ? l : legs[legs.indexOf(l) - 1] ?? l;
    return { dot: on.pts[on.pts.length - 1], tail: on.draw ? [on.pts] : [] };
  }
  // (what it drew in the last moments, leg by leg)
  const tail = legs.filter((g) => g.draw && g.t0 < t && g.t1 > t - TAIL).map((g) => part(g.pts, g.t0 >= t - TAIL ? 0 : share(g, t - TAIL), share(g, t), aspect));
  return { dot: along(l.pts, share(l, t), aspect), tail: tail.filter((r) => r.length > 1) };
}

/** A line drawn by hand, with only the points it needs (`max` at most), rounded */
export function tidyPath(pts: Pt[], max = 24): Pt[] {
  const round = (p: Pt) => ({ x: Math.round(Math.min(100, Math.max(0, p.x)) * 10) / 10, y: Math.round(Math.min(100, Math.max(0, p.y)) * 10) / 10 });
  if (pts.length < 2) return pts.map(round);
  const off = (p: Pt, a: Pt, b: Pt) => {
    const dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy;
    const f = l ? Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l)) : 0;
    return Math.hypot(p.x - a.x - f * dx, p.y - a.y - f * dy);
  };
  const thin = (list: Pt[], by: number): Pt[] => {
    let far = 0, at = 0;
    for (let i = 1; i < list.length - 1; i++) { const d = off(list[i], list[0], list[list.length - 1]); if (d > far) { far = d; at = i; } }
    return far <= by ? [list[0], list[list.length - 1]] : [...thin(list.slice(0, at + 1), by).slice(0, -1), ...thin(list.slice(at), by)];
  };
  let by = 0.6, out = thin(pts, by);
  while (out.length > max) out = thin(pts, (by *= 1.5));
  return out.map(round);
}
