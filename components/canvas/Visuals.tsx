'use client';

import { useLayoutEffect, useRef } from 'react';
import type { ChartElement, DiagramElement } from '@/lib/canvas/types';
import { typeset } from '@/lib/mathText';
import { FractionBars, Graph, NumberLine, Worked } from './MathVisuals';
import { AreaModel, Clocks, Money, Shapes, Table } from './MoreVisuals';

/*
 * The drawn visuals: charts (bars, a line, a pie) and diagrams (steps, a
 * cycle, a timeline, a two-column comparison, sizes side by side). They draw
 * themselves in, one part after another, like a teacher at the board. Sizes
 * are in slide units (cqh), so they look the same at any size.
 */

import { PALETTE, colorAt } from './palette';
export { PALETTE, colorAt };
const INK = '#0f172a';
const SOFT = '#334155';
const pop = (i: number, base = 150) => `pop-in 500ms cubic-bezier(0.34, 1.4, 0.64, 1) ${base + i * 220}ms both`;
const fmt = (v: number, unit?: string) => `${v.toLocaleString('en-US', { maximumFractionDigits: 1 })}${unit ? ` ${unit}` : ''}`;

/* -------------------------------------------------------------- charts */

export function ChartView({ el }: { el: ChartElement }) {
  const label = el.alt ?? el.bars.map((b) => `${b.label}: ${fmt(b.value, el.unit)}`).join(', ');
  return (
    <div role="img" aria-label={label} data-visual="chart" style={{ position: 'absolute', inset: 0 }}>
      {el.kind === 'line' ? <LineChart el={el} /> : el.kind === 'pie' ? <PieChart el={el} /> : <BarChart el={el} />}
    </div>
  );
}

function BarChart({ el }: { el: ChartElement }) {
  const max = Math.max(...el.bars.map((b) => b.value), 1);
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'flex-end', gap: '3%', padding: '1cqh 2% 0' }}>
      {el.bars.map((b, i) => (
        <div key={i} style={{ flex: 1, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', alignItems: 'center', minWidth: 0 }}>
          <div style={{ fontSize: '3.4cqh', fontWeight: 800, color: INK, whiteSpace: 'nowrap' }}>{fmt(b.value, el.unit)}</div>
          <div data-trace={i} data-trace-how="bar" style={{
            width: '78%', height: `${Math.max(2, (b.value / max) * 62)}%`, background: colorAt(el, i, b.color),
            borderRadius: '0.8cqh 0.8cqh 0 0', transformOrigin: 'bottom',
            animation: `bar-grow 700ms cubic-bezier(0.34, 1.3, 0.64, 1) ${200 + i * 220}ms both`,
          }} />
          <div style={{ fontSize: '2.8cqh', fontWeight: 600, color: SOFT, textAlign: 'center', lineHeight: 1.15, marginTop: '0.6cqh', overflowWrap: 'anywhere' }}>{typeset(b.label)}</div>
        </div>
      ))}
    </div>
  );
}

/** A change over time: the line draws itself left to right, values on the points, "when" underneath. */
function LineChart({ el }: { el: ChartElement }) {
  const vals = el.bars.map((b) => b.value);
  const max = Math.max(...vals, 1), min = Math.min(0, ...vals);
  const n = el.bars.length;
  // Plot area inside the box (in %): room for values above and labels below
  const L = 6, R = 94, T = 16, B = 78;
  const px = (i: number) => (n === 1 ? 50 : L + (i / (n - 1)) * (R - L));
  const py = (v: number) => B - ((v - min) / (max - min || 1)) * (B - T);
  const d = el.bars.map((b, i) => `${i ? 'L' : 'M'}${px(i)},${py(b.value)}`).join(' ');
  const color = colorAt(el, 0, el.bars[0]?.color);
  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'visible' }} aria-hidden>
        <line x1={L} y1={B} x2={R} y2={B} stroke="#cbd5e1" strokeWidth={2} vectorEffect="non-scaling-stroke" />
        {/* drawn left to right by uncovering it (dashes don't work with a stretched, non-scaling line) */}
        <g style={{ animation: 'reveal-x 1200ms ease-out 200ms both' }}>
          <path d={`${d} L${px(n - 1)},${B} L${px(0)},${B} Z`} fill={color} fillOpacity={0.12} />
          <path data-trace="L0" d={d} fill="none" stroke={color} strokeWidth={4} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </g>
      </svg>
      {el.bars.map((b, i) => (
        <div key={i}>
          <span data-trace={i} style={{ position: 'absolute', left: `${px(i)}%`, top: `${py(b.value)}%`, width: '2.2cqh', height: '2.2cqh', margin: '-1.1cqh 0 0 -1.1cqh',
            borderRadius: '50%', background: '#fff', border: `0.5cqh solid ${b.color ?? color}`, animation: pop(i, 200 + (1000 * i) / Math.max(1, n - 1) * 0.8) }} />
          <span style={{ position: 'absolute', left: `${px(i)}%`, top: `${py(b.value)}%`, transform: 'translate(-50%, -150%)', fontSize: '3cqh', fontWeight: 800, color: INK, whiteSpace: 'nowrap',
            animation: pop(i, 300 + (1000 * i) / Math.max(1, n - 1) * 0.8) }}>{fmt(b.value, el.unit)}</span>
          <span style={{ position: 'absolute', left: `${px(i)}%`, top: `${B + 3}%`, transform: 'translateX(-50%)', fontSize: '2.7cqh', fontWeight: 600, color: SOFT, whiteSpace: 'nowrap' }}>{typeset(b.label)}</span>
        </div>
      ))}
    </div>
  );
}

/** Parts of a whole: a pie that turns in, with a legend of shares. */
function PieChart({ el }: { el: ChartElement }) {
  const total = el.bars.reduce((s, b) => s + b.value, 0) || 1;
  let at = 0;
  const stops = el.bars.map((b, i) => {
    const from = at;
    at += (b.value / total) * 360;
    return `${colorAt(el, i, b.color)} ${from}deg ${at}deg`;
  });
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', gap: '5%', padding: '0 3%' }}>
      <div style={{ height: '86%', aspectRatio: '1', borderRadius: '50%', background: `conic-gradient(${stops.join(', ')})`, flexShrink: 0,
        boxShadow: '0 0.6cqh 2cqh rgba(15,23,42,0.15)', animation: 'pie-in 900ms cubic-bezier(0.34, 1.2, 0.64, 1) 150ms both' }} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.4cqh', minWidth: 0 }}>
        {el.bars.map((b, i) => (
          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '1cqh', animation: pop(i, 500) }}>
            <span style={{ width: '3cqh', height: '3cqh', borderRadius: '0.5cqh', background: colorAt(el, i, b.color), flexShrink: 0 }} />
            <span style={{ fontSize: '3.8cqh', color: INK, lineHeight: 1.15 }}>
              <b>{Math.round((b.value / total) * 100)}%</b> {b.label}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ diagrams */

/** active: it's the box being said now (a worked example shows its lines as the professor gets to them) */
export function DiagramView({ el, active = false }: { el: DiagramElement; active?: boolean }) {
  const label = el.alt ?? el.items.map((it) => [it.label, it.detail].filter(Boolean).join(': ')).join(el.kind === 'steps' ? ' → ' : ', ');
  const box = useFitInside();
  return (
    <div ref={box} role="img" aria-label={label} data-visual="diagram" style={{ position: 'absolute', inset: 0 }}>
      {el.kind === 'numberline' ? <NumberLine el={el} />
        : el.kind === 'fraction' ? <FractionBars el={el} />
        : el.kind === 'graph' ? <Graph el={el} />
        : el.kind === 'worked' ? <Worked el={el} active={active} />
        : el.kind === 'area' ? <AreaModel el={el} />
        : el.kind === 'clock' ? <Clocks el={el} />
        : el.kind === 'money' ? <Money el={el} />
        : el.kind === 'shape' ? <Shapes el={el} />
        : el.kind === 'table' ? <Table el={el} />
        : el.kind === 'cycle' ? <Cycle el={el} />
        : el.kind === 'timeline' ? <Timeline el={el} />
          : el.kind === 'compare' ? <Compare el={el} />
            : el.kind === 'sizes' ? <Sizes el={el} />
              : <Steps el={el} />}
    </div>
  );
}

/**
 * A diagram with more in it than its box holds (long words, many rows) is drawn smaller, so it stays inside the box,
 * and the highlight round the box goes round all of it. (Was: it spilled out above and below, past the highlight.)
 * One that fits is left exactly as it is.
 */
function useFitInside() {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const outer = box.current;
    const root = outer?.firstElementChild as HTMLElement | null;
    if (!outer || !root) return;
    const fit = () => {
      outer.style.transform = '';
      const kids = [...root.children] as HTMLElement[];
      if (!kids.length || !root.clientHeight) return;
      let top = Infinity, bottom = -Infinity, left = Infinity, right = -Infinity;
      for (const k of kids) {
        top = Math.min(top, k.offsetTop); bottom = Math.max(bottom, k.offsetTop + k.offsetHeight);
        left = Math.min(left, k.offsetLeft); right = Math.max(right, k.offsetLeft + k.offsetWidth);
      }
      const h = root.clientHeight, w = root.clientWidth;
      const s = Math.min(1, h / (bottom - top || 1), w / (right - left || 1));
      if (s > 0.98) return;   // (fits, or near enough)
      const cx = (left + right) / 2, cy = (top + bottom) / 2;
      outer.style.transformOrigin = `${cx}px ${cy}px`;
      outer.style.transform = `translate(${w / 2 - cx}px, ${h / 2 - cy}px) scale(${s * 0.98})`;
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(root);
    document.fonts?.ready.then(fit).catch(() => {});
    return () => ro.disconnect();
  });
  return box;
}

const card = (i: number, color?: string): React.CSSProperties => ({
  background: '#fff', border: `0.45cqh solid ${color ?? PALETTE[i % PALETTE.length]}`, borderRadius: '1.4cqh',
  padding: '1cqh 1.2cqh', boxShadow: '0 0.5cqh 1.5cqh rgba(15,23,42,0.10)', textAlign: 'center', minWidth: 0,
});

/** Boxes joined by arrows, one after another. */
function Steps({ el }: { el: DiagramElement }) {
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', gap: '1%', padding: '0 1%' }}>
      {el.items.map((it, i) => (
        <div key={i} style={{ display: 'contents' }}>
          {i > 0 && <span aria-hidden style={{ fontSize: '6cqh', color: '#94a3b8', fontWeight: 900, animation: pop(i, 50) }}>→</span>}
          <div data-trace={i} data-trace-how="box" style={{ ...card(i, colorAt(el, i, it.color)), flex: 1, maxHeight: '100%', minHeight: '45%', display: 'flex', flexDirection: 'column', justifyContent: 'center', animation: pop(i) }}>
            <div style={{ fontSize: '4cqh', fontWeight: 800, color: INK, lineHeight: 1.15 }}>{typeset(it.label)}</div>
            {it.detail && <div style={{ fontSize: '3cqh', color: SOFT, marginTop: '0.6cqh', lineHeight: 1.2 }}>{typeset(it.detail)}</div>}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Items round a circle, with arrows going round. */
function Cycle({ el }: { el: DiagramElement }) {
  const n = el.items.length;
  const at = (k: number) => {
    const a = -Math.PI / 2 + (k / n) * Math.PI * 2;
    return { x: 50 + 36 * Math.cos(a), y: 50 + 36 * Math.sin(a), a };
  };
  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} aria-hidden>
        <ellipse data-trace-ring cx={50} cy={50} rx={36} ry={36} fill="none" stroke="#cbd5e1" strokeWidth={3} strokeDasharray="6 6" vectorEffect="non-scaling-stroke"
          style={{ animation: 'fade-in 600ms ease both' }} />
      </svg>
      {el.items.map((_, k) => {
        // an arrow halfway to the next item, pointing round the circle
        const a = -Math.PI / 2 + ((k + 0.5) / n) * Math.PI * 2;
        return (
          <span key={`arrow-${k}`} aria-hidden style={{ position: 'absolute', left: `${50 + 36 * Math.cos(a)}%`, top: `${50 + 36 * Math.sin(a)}%`,
            transform: `translate(-50%, -50%) rotate(${a + Math.PI / 2}rad)`, fontSize: '4cqh', color: '#64748b', fontWeight: 900, lineHeight: 1,
            animation: `fade-in 400ms ease ${300 + k * 220}ms both` }}>➜</span>
        );
      })}
      {el.items.map((it, k) => {
        const p = at(k);
        return (
          <div key={k} data-trace={k} data-trace-how="box" style={{ ...card(k, colorAt(el, k, it.color)), position: 'absolute', left: `${p.x}%`, top: `${p.y}%`, transform: 'translate(-50%, -50%)',
            maxWidth: `${Math.max(18, 70 / n)}%`, animation: pop(k) }}>
            <div style={{ fontSize: '3.6cqh', fontWeight: 800, color: INK, lineHeight: 1.15 }}>{typeset(it.label)}</div>
            {it.detail && <div style={{ fontSize: '2.7cqh', color: SOFT, marginTop: '0.3cqh', lineHeight: 1.2 }}>{typeset(it.detail)}</div>}
          </div>
        );
      })}
    </div>
  );
}

/** A line with dated events, labels taking turns above and below. */
function Timeline({ el }: { el: DiagramElement }) {
  const n = el.items.length;
  // Each label is `wide` percent, centred on its dot, so the first and last dots stand half a label in from the edges.
  // (Was: the dots from 8% to 92%, so the first and last labels stuck out of the box)
  const wide = Math.min(30, 90 / n);
  const x = (i: number) => (n === 1 ? 50 : wide / 2 + (i / (n - 1)) * (100 - wide));
  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <div aria-hidden style={{ position: 'absolute', left: '4%', right: '4%', top: '50%', height: '0.7cqh', marginTop: '-0.35cqh', background: '#94a3b8', borderRadius: '1cqh',
        transformOrigin: 'left', animation: 'bar-grow-x 900ms ease-out both' }} />
      {el.items.map((it, i) => {
        const up = i % 2 === 0;
        return (
          <div key={i}>
            <span aria-hidden data-trace={i} style={{ position: 'absolute', left: `${x(i)}%`, top: '50%', width: '2.6cqh', height: '2.6cqh', margin: '-1.3cqh 0 0 -1.3cqh', borderRadius: '50%',
              background: colorAt(el, i, it.color), border: '0.5cqh solid #fff', boxShadow: '0 0 0 0.3cqh #94a3b8', animation: pop(i, 400) }} />
            {/* (placed by its left edge, not a transform: the pop-in's own transform replaced it, so it came in half a label to the right) */}
            <div style={{ position: 'absolute', left: `${x(i) - wide / 2}%`, [up ? 'bottom' : 'top']: '57%', width: `${wide}%`,
              textAlign: 'center', animation: pop(i, 500) }}>
              <div style={{ fontSize: '4.4cqh', fontWeight: 900, color: colorAt(el, i, it.color), lineHeight: 1.1 }}>{typeset(it.label)}</div>
              {it.detail && <div style={{ fontSize: '3cqh', color: SOFT, lineHeight: 1.2, marginTop: '0.4cqh' }}>{typeset(it.detail)}</div>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** A two-column table: what's on each side, row by row. */
function Compare({ el }: { el: DiagramElement }) {
  const [a, b] = el.columns ?? ['', ''];
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'grid', gridTemplateColumns: '1fr 1fr', alignContent: 'center', gap: '1.2cqh 1.5%', padding: '0 1%' }}>
      {(a || b) && [a, b].map((h, i) => (
        <div key={`h${i}`} style={{ fontSize: '4cqh', fontWeight: 900, color: '#fff', background: colorAt(el, i), borderRadius: '1cqh', padding: '1.2cqh 1.4cqh', textAlign: 'center', animation: pop(i, 100) }}>{h}</div>
      ))}
      {el.items.map((it, i) => [it.label, it.detail ?? ''].map((t, j) => (
        <div key={`${i}-${j}`} data-trace={`${i}-${j}`} data-trace-how="under" style={{ fontSize: '3.6cqh', color: INK, background: j ? '#f1f5f9' : '#eff6ff', borderRadius: '1cqh', padding: '1.4cqh 1.6cqh',
          lineHeight: 1.2, fontWeight: j ? 500 : 700, animation: pop(i + j * 0.5, 350) }}>{typeset(t)}</div>
      )))}
    </div>
  );
}

/** Circles sized by value (area), side by side on one line, so sizes compare at a glance. */
function Sizes({ el }: { el: DiagramElement }) {
  const max = Math.max(...el.items.map((it) => it.value ?? 1), 1);
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'flex-end', justifyContent: 'space-around', padding: '0 2% 1cqh' }}>
      {el.items.map((it, i) => {
        const share = Math.sqrt((it.value ?? 1) / max);   // by area, as eyes compare circles
        return (
          <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', height: '100%', justifyContent: 'flex-end', minWidth: 0, flex: 1 }}>
            <div data-trace={i} data-trace-how="oval" style={{ height: `${Math.max(8, share * 66)}%`, aspectRatio: '1', borderRadius: '50%', background: colorAt(el, i, it.color),
              opacity: 0.9, transformOrigin: 'bottom', animation: pop(i, 200) }} />
            <div style={{ fontSize: '3cqh', fontWeight: 800, color: INK, marginTop: '0.6cqh', textAlign: 'center', lineHeight: 1.1 }}>{typeset(it.label)}</div>
            {(it.value !== undefined || it.detail) && (
              <div style={{ fontSize: '2.5cqh', color: SOFT, textAlign: 'center', lineHeight: 1.15 }}>{it.detail ?? fmt(it.value!, el.unit)}</div>
            )}
          </div>
        );
      })}
    </div>
  );
}
