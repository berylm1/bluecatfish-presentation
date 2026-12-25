'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Concept } from '@/lib/canvas/types';
import BigDialog from './BigDialog';

/** Each topic's colour (all dark enough for white words on them) */
export const TOPIC_COLORS = ['#0e7490', '#6d28d9', '#be185d', '#c2410c', '#15803d', '#1d4ed8', '#a16207', '#b91c1c', '#0f766e', '#7e22ce'];

type Line = { key: string; from: string; to: string; d: string };

/**
 * The lesson's ideas as a map: a column for each topic, left to right as the lesson goes, and a line from each idea to
 * the ones that build on it. Click one: what it needs and what it leads to stay lit, and its details open on the right.
 * (Was: small circles pushed about by their links, on black, with names too small to read.)
 */
export default function IdeaMap({ ideas, slideOf, topics, topicOf, selected, onSelect, neededIds, onClose, children }: {
  ideas: Concept[]; slideOf: Map<string, number>; topics: string[]; topicOf: (c: Concept) => string;
  selected: string | null; onSelect: (id: string | null) => void;
  /** Everything the chosen idea builds on, all the way back */
  neededIds: Set<string>;
  onClose: () => void;
  /** The chosen idea's details */
  children: React.ReactNode;
}) {
  const board = useRef<HTMLDivElement>(null);
  const side = useRef<HTMLDivElement>(null);
  const cards = useRef(new Map<string, HTMLElement>());
  const [lines, setLines] = useState<{ w: number; h: number; all: Line[] }>({ w: 0, h: 0, all: [] });

  const columns = useMemo(() => {
    const names = [...topics, ...(ideas.some((c) => !topics.includes(topicOf(c))) ? [''] : [])];
    return names.map((t, i) => ({ topic: t, color: t ? TOPIC_COLORS[i % TOPIC_COLORS.length] : '#475569',
      ideas: ideas.filter((c) => (t ? topicOf(c) === t : !topics.includes(topicOf(c)))).sort((a, b) => (slideOf.get(a.id) ?? 999) - (slideOf.get(b.id) ?? 999)) })).filter((c) => c.ideas.length);
  }, [ideas, topics, topicOf, slideOf]);

  // The lines go from card to card, so they're worked out from where the cards ended up
  const draw = useCallback(() => {
    const b = board.current;
    if (!b) return;
    const o = b.getBoundingClientRect();
    const at = (id: string) => { const r = cards.current.get(id)?.getBoundingClientRect(); return r ? { l: r.left - o.left, r: r.right - o.left, y: r.top - o.top + r.height / 2 } : null; };
    const all: Line[] = [];
    for (const c of ideas) for (const n of c.needs) {
      const a = at(n), z = at(c.id);
      if (!a || !z) continue;
      const key = `${n}>${c.id}`;
      if (Math.abs(a.l - z.l) < 4) all.push({ key, from: n, to: c.id, d: `M${a.l},${a.y} C${a.l - 24},${a.y} ${z.l - 24},${z.y} ${z.l - 3},${z.y}` });   // (one column: round its left side)
      else {
        const on = a.l < z.l;
        const x1 = on ? a.r : a.l, x2 = on ? z.l - 3 : z.r + 3, bend = Math.max(18, Math.abs(x2 - x1) * 0.45) * (on ? 1 : -1);
        all.push({ key, from: n, to: c.id, d: `M${x1},${a.y} C${x1 + bend},${a.y} ${x2 - bend},${z.y} ${x2},${z.y}` });
      }
    }
    setLines({ w: o.width, h: o.height, all });
  }, [ideas]);
  useLayoutEffect(() => {
    draw();
    const ro = new ResizeObserver(draw);
    if (board.current) ro.observe(board.current);
    return () => ro.disconnect();
  }, [draw, columns, selected]);

  // Another idea: its details from the top, and its card in view
  useEffect(() => {
    if (!selected) return;
    side.current?.scrollTo({ top: 0 });
    cards.current.get(selected)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [selected]);

  const sel = selected ? ideas.find((c) => c.id === selected) ?? null : null;
  const nextIds = new Set(sel ? ideas.filter((c) => c.needs.includes(sel.id)).map((c) => c.id) : []);
  return (
    <BigDialog name="ideas" title="Idea map" onClose={onClose} about={<>{ideas.length} ideas, in the order they’re taught. A line goes from an idea to one that builds on it.</>}>
      <div className="flex-1 min-w-0 overflow-auto" onClick={() => onSelect(null)} data-idea-board>
        <div ref={board} className="relative min-h-full min-w-full w-fit grid items-start p-5 pt-4" style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(128px, 1fr))`, columnGap: 30 }}>
          <svg className="absolute inset-0 pointer-events-none" width={lines.w} height={lines.h} aria-hidden>
            <defs>
              <marker id="idea-end" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#7a8ca3" /></marker>
              <marker id="idea-end-on" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10z" fill="#0e7490" /></marker>
            </defs>
            {lines.all.map((l) => {
              const on = !!sel && (l.from === sel.id || l.to === sel.id || (neededIds.has(l.to) && neededIds.has(l.from)));
              return <path key={l.key} d={l.d} fill="none" stroke={on ? '#0e7490' : '#7a8ca3'} strokeWidth={on ? 2.5 : 1.5} opacity={sel && !on ? 0.2 : 1} markerEnd={`url(#${on ? 'idea-end-on' : 'idea-end'})`} />;
            })}
          </svg>
          {columns.map((col) => (
            <section key={col.topic || '(none)'} className="relative min-w-0 max-w-[300px] flex flex-col gap-3.5">
              <h3 className="min-h-12 px-2.5 py-1.5 rounded-lg text-white text-[13px] leading-tight font-bold flex items-center" style={{ background: col.color }}>{col.topic || 'No slide any more'}</h3>
              {col.ideas.map((c) => {
                const on = selected === c.id, needed = neededIds.has(c.id), next = nextIds.has(c.id);
                const at = slideOf.get(c.id);
                return (
                  <button key={c.id} ref={(el) => { if (el) cards.current.set(c.id, el); else cards.current.delete(c.id); }} data-idea-card={c.id} aria-pressed={on}
                    onClick={(e) => { e.stopPropagation(); onSelect(on ? null : c.id); }}
                    className={`text-left rounded-lg border-l-[5px] border-y border-r px-2.5 py-2 bg-white shadow-sm hover:shadow-md ${on ? 'border-cyan-700 ring-[3px] ring-cyan-700' : needed || next ? 'border-cyan-700' : 'border-slate-300 hover:border-slate-500'} ${sel && !on && !needed && !next ? '[&>*]:opacity-50 hover:[&>*]:opacity-100 shadow-none' : ''}`}
                    style={{ borderLeftColor: sel && !on && !needed && !next ? `${col.color}66` : col.color }}>
                    <span className="block text-sm font-semibold leading-snug text-slate-900 [overflow-wrap:anywhere]">{c.name}</span>
                    <span className="block text-xs text-slate-600 mt-0.5">{at === undefined ? 'No slide' : `Slide ${at + 1}`}{needed && <b className="text-cyan-800"> · needed first</b>}{next && <b className="text-cyan-800"> · builds on this</b>}</span>
                    {c.means && <span className="mt-1 text-xs leading-snug text-slate-700 line-clamp-3">{c.means}</span>}
                  </button>
                );
              })}
            </section>
          ))}
        </div>
      </div>
      {sel ? (
        <aside ref={side} className="w-[22rem] shrink-0 border-l border-slate-300 bg-[#e9eef4] p-3 overflow-y-auto" data-idea-side>{children}</aside>
      ) : (
        <p className="absolute bottom-7 left-1/2 -translate-x-1/2 pointer-events-none px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-semibold shadow-lg">Click an idea to see what it builds on, and to change it</p>
      )}
    </BigDialog>
  );
}
