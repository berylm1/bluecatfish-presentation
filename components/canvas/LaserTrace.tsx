'use client';

import { useEffect, useRef } from 'react';
import type { SlideElement } from '@/lib/canvas/types';
import { laserAt, legsFor, type Leg, type Placed, type Pt, type Stop } from '@/lib/canvas/trace';

/** What the laser follows on a drawing while it's being said (lib/canvas/trace.ts) */
export type Tracing = { elementId: string; stops: Stop[]; getAudio: () => HTMLAudioElement | null; still?: boolean };

export const DOT = {
  background: 'radial-gradient(circle, #fff 0 18%, #ff2d2d 30%, rgba(255,45,45,0.55) 60%, rgba(255,45,45,0) 72%)',
  boxShadow: '0 0 1.6cqh 0.4cqh rgba(255, 40, 40, 0.65)',
};

/**
 * The laser on its way: the dot, and the glowing tail behind it. Points are % of the box it's in. Moved straight on the
 * page each frame, not through React (it moves the whole time a drawing is explained).
 */
export function Tracer({ legs, clock, still, word }: {
  /** The way it goes, now (measured again as the drawing settles) */
  legs: (box: DOMRect, seconds: number) => Leg[];
  /** Where in the clip we are, and how long it is (seconds); null: not playing */
  clock: () => { t: number; duration: number } | null;
  still?: boolean; word?: string;
}) {
  const root = useRef<HTMLSpanElement>(null), dot = useRef<HTMLSpanElement>(null), wide = useRef<SVGPathElement>(null), thin = useRef<SVGPathElement>(null);
  const now = useRef({ legs, clock });
  now.current = { legs, clock };
  useEffect(() => {
    const quiet = still || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let frame = 0, measured = 0, way: Leg[] = [], aspect = 1, at = { t: 0, duration: 0 };
    const step = (ms: number) => {
      frame = requestAnimationFrame(step);
      const host = root.current;
      if (!host || !dot.current) return;
      at = now.current.clock() ?? at;   // (paused: it stays where it is)
      if (ms - measured > 200) {
        measured = ms;
        const box = host.getBoundingClientRect();
        aspect = box.height ? box.width / box.height : 1;
        way = at.duration ? now.current.legs(box, at.duration) : [];
      }
      const l = way.length ? laserAt(way, at.t, aspect, quiet) : null;
      host.style.opacity = l ? '1' : '0';
      host.dataset.on = l ? 'yes' : 'no';
      if (!l) return;
      dot.current.style.left = `${l.dot.x}%`;
      dot.current.style.top = `${l.dot.y}%`;
      const d = l.tail.map((r) => r.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ')).join(' ');
      wide.current?.setAttribute('d', d);
      thin.current?.setAttribute('d', d);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [still]);
  return (
    <span ref={root} aria-hidden data-laser-trace={word ?? ''} style={{ position: 'absolute', inset: 0, zIndex: 5, pointerEvents: 'none', opacity: 0, transition: 'opacity 250ms ease' }}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'visible' }}>
        <path ref={wide} fill="none" stroke="#ff2d2d" strokeOpacity={0.3} strokeWidth={12} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        <path ref={thin} fill="none" stroke="#ff2d2d" strokeOpacity={0.85} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <span ref={dot} style={{ position: 'absolute', width: '3cqh', height: '3cqh', margin: '-1.5cqh 0 0 -1.5cqh', borderRadius: '50%', ...DOT }} />
    </span>
  );
}

const WAYS: Partial<Record<string, 'line' | 'ring'>> = { timeline: 'line', numberline: 'line', line: 'line', cycle: 'ring' };

/** Follows a drawing's parts as they're said. It has to sit right beside the drawing, in the same box. */
export default function LaserTrace({ el, tracing }: { el: SlideElement; tracing: Tracing }) {
  const here = useRef<HTMLSpanElement>(null);
  return (
    <span ref={here} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
      <Tracer still={tracing.still} word={el.id}
        clock={() => { const a = tracing.getAudio(); return a && Number.isFinite(a.duration) && a.duration > 0 ? { t: a.currentTime, duration: a.duration } : null; }}
        legs={(box, seconds) => {
          const drawing = here.current?.parentElement?.querySelector('[data-visual]');
          return drawing ? legsFor(place(drawing, tracing.stops, box, WAYS[('kind' in el && el.kind) || '']), seconds) : [];
        }} />
    </span>
  );
}

/** Where the parts are, in % of the box */
function place(drawing: Element, stops: Stop[], box: DOMRect, way?: 'line' | 'ring'): Placed[] {
  if (!box.width || !box.height) return [];
  const pct = (x: number, y: number): Pt => ({ x: ((x - box.left) / box.width) * 100, y: ((y - box.top) / box.height) * 100 });
  const find = (key: string) => drawing.querySelector(`[data-trace="${key}"]`);
  const centre = (e: Element) => { const r = e.getBoundingClientRect(); return pct(r.left + r.width / 2, r.top + r.height / 2); };
  const out: Placed[] = [];
  let before: number | null = null;
  for (const s of stops) {
    const e = find(s.key);
    if (!e) continue;
    const { shape: round, seconds } = outline(e, pct);
    let shape = round;
    const n = Number(s.key);
    let between: Pt[] | undefined;
    if (before !== null && Number.isInteger(n)) {
      const from: number = before;
      // along the line through the points between them, or round the ring
      if (way === 'line') {
        const step = n > from ? 1 : -1;
        between = [];
        for (let k = from + step; k !== n; k += step) { const m = find(`${k}`); if (m) between.push(centre(m)); }
      } else if (way === 'ring') {
        const ring = drawing.querySelector('[data-trace-ring]'), a = find(`${from}`);
        if (ring && a) between = arc(ring.getBoundingClientRect(), a.getBoundingClientRect(), e.getBoundingClientRect(), pct);
        if (between?.length) shape = startAt(round, between[between.length - 1]);
      }
    }
    out.push({ at: s.at, shape, seconds, way: between, apart: way === 'ring' });
    if (Number.isInteger(n)) before = n;
  }
  return out;
}

/** Round the ring from one card to the next, the way its arrows go */
function arc(ring: DOMRect, a: DOMRect, b: DOMRect, pct: (x: number, y: number) => Pt): Pt[] {
  const cx = ring.left + ring.width / 2, cy = ring.top + ring.height / 2, rx = ring.width / 2, ry = ring.height / 2;
  const angle = (r: DOMRect) => Math.atan2((r.top + r.height / 2 - cy) / (ry || 1), (r.left + r.width / 2 - cx) / (rx || 1));
  const from = angle(a);
  let to = angle(b);
  while (to <= from + 0.01) to += Math.PI * 2;
  const inside = (r: DOMRect, x: number, y: number) => x > r.left && x < r.right && y > r.top && y < r.bottom;
  const out: Pt[] = [];
  // (from the edge of one card to the edge of the next: never across their words)
  for (let i = 0; i <= 40; i++) {
    const t = from + ((to - from) * i) / 40, x = cx + rx * Math.cos(t), y = cy + ry * Math.sin(t);
    if (!inside(a, x, y) && !inside(b, x, y)) out.push(pct(x, y));
  }
  return out;
}

/** A closed outline, begun at its point nearest to `p` */
function startAt(shape: Pt[], p: Pt): Pt[] {
  const first = shape[0], last = shape[shape.length - 1];
  if (shape.length < 4 || Math.hypot(first.x - last.x, first.y - last.y) > 0.5) return shape;
  const ring = shape.slice(0, -1);
  const k = ring.reduce((best, q, i) => (Math.hypot(q.x - p.x, q.y - p.y) < Math.hypot(ring[best].x - p.x, ring[best].y - p.y) ? i : best), 0);
  return [...ring.slice(k), ...ring.slice(0, k), ring[k]];
}

/** The points round (or along) one part: how is the drawing's to say (data-trace-how) */
function outline(e: Element, pct: (x: number, y: number) => Pt): { shape: Pt[]; seconds: number } {
  if (e instanceof SVGGeometryElement) {
    const m = e.getScreenCTM(), length = e.getTotalLength();
    if (m && length) {
      const pts = Array.from({ length: 61 }, (_, i) => { const p = e.getPointAtLength((length * i) / 60).matrixTransform(m); return pct(p.x, p.y); });
      // (a shape or a clock's edge: from its top, as a person would)
      return { seconds: 2.4, shape: startAt(pts, pts.reduce((a, b) => (b.y < a.y - 0.01 ? b : a))) };
    }
  }
  const r = e.getBoundingClientRect(), { left: l, right: rt, top: t, bottom: b } = r;
  switch (e.getAttribute('data-trace-how')) {
    case 'box': return { seconds: 1.5, shape: [pct(l, b), pct(l, t), pct(rt, t), pct(rt, b), pct(l, b)] };
    case 'under': return { seconds: 0.9, shape: [pct(l + r.width * 0.05, b), pct(rt - r.width * 0.05, b)] };
    case 'bar': return { seconds: 1.3, shape: [pct(l, b), pct(l, t), pct(rt, t), pct(rt, b)] };
    case 'oval': return { seconds: 1.5, shape: Array.from({ length: 41 }, (_, i) => { const a = -Math.PI / 2 + (i / 40) * Math.PI * 2; return pct(l + r.width * (0.5 + Math.cos(a) / 2), t + r.height * (0.5 + Math.sin(a) / 2)); }) };
    default: return { seconds: 0, shape: [pct(l + r.width / 2, t + r.height / 2)] };
  }
}
