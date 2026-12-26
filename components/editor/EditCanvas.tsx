'use client';

import { useRef, useState } from 'react';
import SlideCanvas from '@/components/canvas/SlideCanvas';
import type { Slide, SlideElement } from '@/lib/canvas/types';
import { contentRect } from '@/lib/canvas/laser';
import { tidyPath } from '@/lib/canvas/trace';
import { answerState } from '@/lib/canvas/aiFields';
import Icon from '@/components/Icon';

// The slide being edited: the real renderer underneath, and on top a box per
// element that can be clicked, dragged and resized. Positions stay in percent.

type Handle = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';
const HANDLES: Handle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
const MIN = 3;          // smallest box, % of the slide
const GRID = 0.5;       // positions snap to half a percent
const SNAP = 1;         // within 1% of the slide's centre line, snap to it

const snap = (v: number) => Math.round(v / GRID) * GRID;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export const IMAGE_DRAG_TYPE = 'application/x-canvas-image';

export default function EditCanvas({
  slide,
  selected,
  onSelect,
  onChange,
  onDropImage,
  onEditText,
  warnIds,
  placing,
  onPlace,
  drawing,
  onDraw,
  width,
  onClickBox,
}: {
  /** How wide the slide is drawn (the page fits it to the room there is) */
  width?: string;
  /** A box was clicked (pressed and let go without dragging it): its words open on the right */
  onClickBox?: (e: PointerEvent) => void;
  slide: Slide;
  selected: string | null;
  onSelect: (id: string | null) => void;
  /** group: one undo step per drag */
  onChange: (id: string, patch: Partial<SlideElement>, group: string) => void;
  onDropImage: (img: { url: string; description: string; credit?: string; creditUrl?: string }, x: number, y: number) => void;
  onEditText: () => void;
  warnIds: Set<string>;
  /** Placing a laser mark on this element: the next click on it puts the mark there */
  placing?: { elId: string; index: number } | null;
  onPlace?: (x: number, y: number) => void;
  /** Drawing a laser mark's line on this box: press, draw, let go */
  drawing?: { elId: string } | null;
  onDraw?: (path: { x: number; y: number }[]) => void;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [guides, setGuides] = useState<{ v: boolean; h: boolean }>({ v: false, h: false });

  const startDrag = (e: React.PointerEvent, el: SlideElement, handle: Handle | null) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    onSelect(el.id);
    const rect = wrapRef.current!.getBoundingClientRect();
    const start = { px: e.clientX, py: e.clientY, x: el.x, y: el.y, w: el.w, h: el.h };
    const group = `drag:${el.id}:${Date.now()}`;
    const target = e.currentTarget as HTMLElement;
    target.setPointerCapture(e.pointerId);

    let moved = false;
    const move = (ev: PointerEvent) => {
      // (a hand that shakes a little on a click hasn't dragged it)
      if (!moved && Math.hypot(ev.clientX - start.px, ev.clientY - start.py) < 3) return;
      moved = true;
      const dx = ((ev.clientX - start.px) / rect.width) * 100;
      const dy = ((ev.clientY - start.py) / rect.height) * 100;
      let { x, y, w, h } = start;
      if (!handle) {
        x = clamp(snap(start.x + dx), 0, 100 - w);
        y = clamp(snap(start.y + dy), 0, 100 - h);
        // Centre lines of the slide
        const v = Math.abs(x + w / 2 - 50) < SNAP;
        const hz = Math.abs(y + h / 2 - 50) < SNAP;
        if (v) x = 50 - w / 2;
        if (hz) y = 50 - h / 2;
        setGuides({ v, h: hz });
      } else {
        if (handle.includes('e')) w = clamp(snap(start.w + dx), MIN, 100 - start.x);
        if (handle.includes('s')) h = clamp(snap(start.h + dy), MIN, 100 - start.y);
        if (handle.includes('w')) {
          x = clamp(snap(start.x + dx), 0, start.x + start.w - MIN);
          w = start.x + start.w - x;
        }
        if (handle.includes('n')) {
          y = clamp(snap(start.y + dy), 0, start.y + start.h - MIN);
          h = start.y + start.h - y;
        }
      }
      onChange(el.id, { x, y, w, h }, group);
    };
    const up = (ev: PointerEvent) => {
      if (!moved && !handle && ev.type === 'pointerup') onClickBox?.(ev);
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', up);
      target.removeEventListener('pointercancel', up);
      setGuides({ v: false, h: false });
    };
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', up);
    target.addEventListener('pointercancel', up);
  };

  const onDrop = (e: React.DragEvent) => {
    const raw = e.dataTransfer.getData(IMAGE_DRAG_TYPE);
    if (!raw) return;
    e.preventDefault();
    const rect = wrapRef.current!.getBoundingClientRect();
    onDropImage(JSON.parse(raw), ((e.clientX - rect.left) / rect.width) * 100, ((e.clientY - rect.top) / rect.height) * 100);
  };

  // Where a picture is drawn in its box (marks on a picture are % of the picture itself)
  const picRect = (el: SlideElement) => {
    if (el.type !== 'image') return { x: 0, y: 0, w: 100, h: 100 };
    const img = wrapRef.current?.querySelector<HTMLImageElement>(`[data-element-id="${CSS.escape(el.id)}"] img`);
    const box = img?.parentElement?.getBoundingClientRect();
    return img && box ? contentRect(box.width, box.height, img.naturalWidth, img.naturalHeight, el.fit ?? 'contain', el.focus, el.zoom) : { x: 0, y: 0, w: 100, h: 100 };
  };
  const placeAt = (e: React.PointerEvent, el: SlideElement) => {
    e.stopPropagation();
    e.preventDefault();
    const round = (v: number) => Math.round(Math.min(100, Math.max(0, v)) * 10) / 10;
    if (el.type === 'activity') {
      // An explore spot: % of the picture inside the hands-on box (under its instruction line)
      const img = wrapRef.current?.querySelector<HTMLImageElement>(`[data-element-id="${CSS.escape(el.id)}"] [data-activity] img`);
      if (!img) return;
      const ib = img.getBoundingClientRect();
      const r = contentRect(ib.width, ib.height, img.naturalWidth, img.naturalHeight, 'contain');
      const bx = ((e.clientX - ib.left) / ib.width) * 100, by = ((e.clientY - ib.top) / ib.height) * 100;
      onPlace?.(round(((bx - r.x) / r.w) * 100), round(((by - r.y) / r.h) * 100));
      return;
    }
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const r = picRect(el);
    const bx = ((e.clientX - box.left) / box.width) * 100, by = ((e.clientY - box.top) / box.height) * 100;
    onPlace?.(round(((bx - r.x) / r.w) * 100), round(((by - r.y) / r.h) * 100));
  };

  const [line, setLine] = useState<{ x: number; y: number }[] | null>(null);   // the line being drawn, in % of the box
  const startLine = (e: React.PointerEvent, el: SlideElement) => {
    e.stopPropagation();
    e.preventDefault();
    const target = e.currentTarget as HTMLElement;
    target.setPointerCapture(e.pointerId);
    const box = target.getBoundingClientRect(), r = picRect(el);
    const at = (ev: { clientX: number; clientY: number }) => ({ x: ((ev.clientX - box.left) / box.width) * 100, y: ((ev.clientY - box.top) / box.height) * 100 });
    const pts = [at(e)];
    setLine([...pts]);
    const move = (ev: PointerEvent) => { pts.push(at(ev)); setLine([...pts]); };
    const done = () => {
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', done);
      target.removeEventListener('pointercancel', done);
      setLine(null);
      // (stored in % of the picture, like a mark; a click with no line drawn: still waiting for one)
      const path = tidyPath(pts.map((p) => ({ x: ((p.x - r.x) / r.w) * 100, y: ((p.y - r.y) / r.h) * 100 })));
      const length = path.slice(1).reduce((n, p, i) => n + Math.hypot(p.x - path[i].x, p.y - path[i].y), 0);
      if (path.length > 1 && length > 3) onDraw?.(path);
    };
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', done);
    target.addEventListener('pointercancel', done);
  };
  const lineSvg = (pts: { x: number; y: number }[]) => (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full pointer-events-none overflow-visible" aria-hidden>
      <polyline points={pts.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke="#fff" strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      <polyline points={pts.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke="#dc2626" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );

  // Front-most first, so clicks land on what's on top
  const ordered = [...slide.elements].sort((a, b) => (a.z ?? 1) - (b.z ?? 1));

  return (
    <div
      ref={wrapRef}
      className="relative select-none"
      style={{ width: width ?? 'min(100%, calc((100vh - 190px) * 16 / 9))' }}
      onPointerDown={() => onSelect(null)}
      onDragOver={(e) => { if (e.dataTransfer.types.includes(IMAGE_DRAG_TYPE)) e.preventDefault(); }}
      onDrop={onDrop}
    >
      <SlideCanvas slide={slide} width="100%">
        {ordered.map((el) => {
          const isSel = el.id === selected;
          return (
            <div
              key={el.id}
              data-edit-box={el.id}
              onPointerDown={(e) => startDrag(e, el, null)}
              onDoubleClick={() => el.type === 'text' && onEditText()}
              className={`group absolute cursor-move ${isSel ? 'outline outline-2 outline-cyan-700' : 'hover:outline hover:outline-1 hover:outline-cyan-600'}`}
              style={{
                left: `${el.x}%`, top: `${el.y}%`, width: `${el.w}%`, height: `${el.h}%`,
                zIndex: 50 + (el.z ?? 1),
                outlineStyle: isSel ? 'solid' : undefined,
                boxShadow: warnIds.has(el.id) ? 'inset 0 0 0 2px rgba(245, 158, 11, 0.8)' : undefined,
              }}
            >
              {el.silent && !isSel && (
                <span className="absolute -top-0.5 -left-0.5 px-1 rounded-br bg-slate-700/90 text-xs text-white pointer-events-none hidden group-hover:block">silent</span>
              )}
              {/* Written by the AI (spoken words or plain version): a faint dashed purple outline and a tag */}
              {(el.sayByAI || el.plainByAI) && (
                <>
                  {!isSel && <span className="absolute inset-0 rounded-sm border border-dashed border-violet-500/60 pointer-events-none" />}
                  {/* (not on the selected one: a corner's handle sat on it, and the right side says it) */}
                  {!isSel && <span
                    className="absolute -top-0.5 -right-0.5 px-1 rounded-bl bg-[#ddd3f6]/95 text-xs font-medium text-violet-950 pointer-events-none flex items-center gap-0.5"
                    title={`AI-written: ${[el.sayByAI && 'spoken words', el.plainByAI && 'plain version'].filter(Boolean).join(' and ')}`}
                  >
                    <Icon name="sparkle" size={11} /> AI
                  </span>}
                </>
              )}
              {/* A picture that needs a description (the AI writes its words, caption and laser marks from it) */}
              {el.type === 'image' && !el.alt?.trim() && (!el.silent || ((el.z ?? 1) > 0 && el.w * el.h >= 100)) && (
                <span className="absolute bottom-0 left-4 px-1 rounded-t bg-amber-300 text-xs font-semibold text-slate-950 pointer-events-none" data-no-description
                  title="No description: select it and press Describe it with AI (or Describe all, in Review)">
                  No description
                </span>
              )}
              {/* A hands-on box whose answers the knowledge base doesn't back up, or that the AI fixed */}
              {el.type === 'activity' && answerState(el) === 'flagged' && (
                <span className="absolute bottom-0 left-4 px-1 rounded-t bg-amber-300 text-xs font-semibold text-slate-950 pointer-events-none" data-answer-flag
                  title={`Check the answers: ${(el.answerCheck?.notes ?? []).join('; ')}`}>
                  Check answers
                </span>
              )}
              {el.type === 'activity' && answerState(el) === 'fixed' && (
                <span className="absolute bottom-0 left-4 px-1 rounded-t bg-emerald-700 text-xs font-semibold text-white pointer-events-none" data-answer-fixed
                  title={`The AI fixed: ${(el.answerCheck?.fixed ?? []).join('; ')}`}>
                  ✓ AI fixed answers
                </span>
              )}
              {/* Laser marks of the selected element, numbered */}
              {isSel && (el.pointers ?? []).map((m, i) => {
                const r = picRect(el);
                return (
                  <span key={i}>
                  {m.path && m.path.length > 1 && lineSvg(m.path.map((p) => ({ x: r.x + (p.x / 100) * r.w, y: r.y + (p.y / 100) * r.h })))}
                  <span className="absolute w-5 h-5 -ml-2.5 -mt-2.5 rounded-full bg-red-600 border-2 border-white text-xs font-bold text-white flex items-center justify-center pointer-events-none shadow"
                    style={{ left: `${r.x + (m.x / 100) * r.w}%`, top: `${r.y + (m.y / 100) * r.h}%`, zIndex: 2 }}>{i + 1}</span>
                  </span>
                );
              })}
              {drawing?.elId === el.id && (
                <div className="absolute inset-0 cursor-crosshair bg-red-500/10 outline outline-2 outline-dashed outline-red-500 touch-none" style={{ zIndex: 3 }} data-draw-here
                  onPointerDown={(e) => startLine(e, el)} title="Press, draw the line the laser should follow, and let go">
                  {line && lineSvg(line)}
                </div>
              )}
              {placing?.elId === el.id && (
                <div className="absolute inset-0 cursor-crosshair bg-red-500/10 outline outline-2 outline-dashed outline-red-500" style={{ zIndex: 3 }}
                  onPointerDown={(e) => placeAt(e, el)} title={el.type === 'activity' ? 'Click where the spot goes on the picture' : 'Click where the laser should point'} />
              )}
              {isSel && HANDLES.map((h) => (
                <span
                  key={h}
                  onPointerDown={(e) => startDrag(e, el, h)}
                  className="absolute w-3 h-3 bg-white border-2 border-cyan-700 rounded-sm"
                  style={{
                    // inside the box, so handles at the slide's edge aren't cut off
                    left: h.includes('w') ? 0 : h.includes('e') ? 'calc(100% - 12px)' : 'calc(50% - 6px)',
                    top: h.includes('n') ? 0 : h.includes('s') ? 'calc(100% - 12px)' : 'calc(50% - 6px)',
                    cursor: `${h}-resize`,
                  }}
                />
              ))}
            </div>
          );
        })}
        {guides.v && <div className="absolute top-0 bottom-0 left-1/2 w-px bg-pink-500 pointer-events-none" style={{ zIndex: 200 }} />}
        {guides.h && <div className="absolute left-0 right-0 top-1/2 h-px bg-pink-500 pointer-events-none" style={{ zIndex: 200 }} />}
      </SlideCanvas>
    </div>
  );
}
