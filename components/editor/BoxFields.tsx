'use client';

import { useEffect, useRef, useState } from 'react';
import Icon from '@/components/Icon';
import { colorAt } from '@/components/canvas/palette';
import { answerBasis } from '@/lib/canvas/aiFields';
import { activityReady } from '@/lib/canvas/queue';
import { parseFraction } from '@/lib/mathText';
import type { ActivityElement, DiagramElement, SlideElement } from '@/lib/canvas/types';
import { AiBadge } from './AiBadge';
import { SHAPES, angleName, isAngle } from './templates';
import { input, label, small } from './ui';

// The fields only some boxes have: a picture's description, laser marks, a diagram's or chart's parts and colours, and
// the hands-on boxes' answers. (Inspector.tsx puts them in the side panel; BoxRow.tsx has the
// quick ones: colours and the laser.)

/** "Describe it": the AI looks at the picture and writes its description (an undoable edit, then yours). */
export function DescribeButton({ src, hasText, big, about, onDescribed }: {
  src: string;
  hasText: boolean;
  /** A full-width button (no description yet), not a small link */
  big?: boolean;
  about?: { lessonTitle?: string; topic?: string };
  onDescribed: (text: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // a new picture: the last one's error doesn't apply
  useEffect(() => { setError(null); }, [src]);
  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/editor/describe-image', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ src, lessonTitle: about?.lessonTitle, topic: about?.topic }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d.description) throw new Error(d.error || `It didn't work (${res.status})`);
      onDescribed(d.description);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <button className={big ? 'w-full mt-1.5 px-3 py-2 rounded-md bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold disabled:opacity-60' : 'px-1.5 py-1 -my-1 rounded text-xs font-semibold text-violet-800 hover:bg-violet-50 disabled:opacity-50'}
        onClick={run} disabled={busy} data-describe-it
        title="The AI looks at the picture and writes what it shows (Ctrl+Z undoes it)">
        {busy ? 'Looking at the picture…' : hasText ? 'Rewrite with AI' : big ? 'Describe it with AI' : 'Describe it'}
      </button>
      {error && <p className="basis-full text-xs text-red-700 mt-1" role="alert">{error}</p>}
    </>
  );
}

/**
 * Laser-pointer marks: when the professor says the phrase, a red dot points
 * at the spot. "Place" then a click on the slide puts the mark there.
 */
export function LaserMarks({ el, update, placing, onPlace, lines }: {
  el: SlideElement;
  update: (patch: Partial<SlideElement>) => void;
  placing: number | null;
  /** Which mark is being placed on the slide; or `line`: its line is being drawn */
  onPlace?: (index: number | null, line?: boolean) => void;
  /** Marks can have a line to follow (LASER_TRACING): the mark whose line is being drawn */
  lines?: { drawing: number | null };
}) {
  const marks = el.pointers ?? [];
  const spoken = (el.say ?? (el.type === 'text' ? el.text : '')).toLowerCase();
  const set = (next: typeof marks) => update({ pointers: next, pointersByAI: undefined });   // a person's marks: the AI leaves them alone
  return (
    <div>
      <label className={label}>Laser pointer <AiBadge show={el.pointersByAI} /></label>
      <p className="text-xs text-slate-500 mb-2">When the professor says a phrase, a red dot points at a spot{el.type === 'image' ? ' on the picture' : ''}.</p>
      {!marks.length && (
        <p className="text-xs text-slate-500 mb-2">
          {el.pointers === undefined && el.type === 'image' && /^https:\/\//.test(el.src)
            ? 'No marks yet: when you save, the AI looks at the picture and places up to 3 where they help (sometimes none). Or add your own.'
            : el.pointers === undefined && el.type === 'image'
              ? 'No marks yet, and the AI can’t look at this picture (it isn’t a web address), so add them here if you want the dot.'
              : lines && (el.type === 'chart' || el.type === 'diagram') ? 'No marks needed: on a drawing the laser follows the words by itself, along the line or round the part being named. Add marks to choose the spots yourself instead.'
              : el.pointers === undefined
                ? 'No marks: the AI only places them on pictures. Add your own to point at part of this box.'
                : 'None: you (or the AI) chose no marks for this one.'}
        </p>
      )}
      <div className="flex flex-col gap-1.5">
        {marks.map((m, i) => {
          const heard = !m.word.trim() || spoken.includes(m.word.toLowerCase().trim());
          return (
            <div key={i} className="flex flex-col gap-0.5">
              <div className="flex gap-1 items-center">
                <span className="w-5 h-5 shrink-0 rounded-full bg-red-500 text-white text-xs font-bold flex items-center justify-center">{i + 1}</span>
                <input
                  className={input}
                  value={m.word}
                  placeholder="Phrase from the spoken words"
                  onChange={(e) => set(marks.map((x, j) => (j === i ? { ...x, word: e.target.value } : x)))}
                />
                <button className={`${small} ${placing === i ? '!bg-red-500 !text-white hover:!bg-red-600' : ''}`} onClick={() => onPlace?.(placing === i ? null : i)}>
                  {placing === i ? 'Click the slide…' : 'Place'}
                </button>
                <button className={`${small} text-red-600`} onClick={() => { onPlace?.(null); set(marks.filter((_, j) => j !== i)); }} aria-label={`Remove mark ${i + 1}`}>✕</button>
              </div>
              {lines && (
                <div className="pl-6 flex items-center gap-2 text-xs text-slate-700">
                  <button className={`${small} ${lines.drawing === i ? '!bg-red-600 !text-white hover:!bg-red-700' : ''}`} onClick={() => onPlace?.(lines.drawing === i ? null : i, true)} data-draw-line>
                    {lines.drawing === i ? 'Draw on the slide…' : m.path ? 'Draw it again' : 'Draw a line'}
                  </button>
                  {m.path
                    ? <>Follows your line <button className="underline" onClick={() => set(marks.map((x, j) => (j === i ? { ...x, path: undefined } : x)))}>Remove line</button></>
                    : 'to have the laser follow it'}
                </div>
              )}
              {!heard && <p className="text-xs text-amber-700 pl-6">The spoken words don’t contain this phrase, so the dot won’t show.</p>}
            </div>
          );
        })}
        {marks.length < 3 && (
          <button className={`${small} self-start`} onClick={() => { set([...marks, { word: '', x: 50, y: 50 }]); onPlace?.(marks.length); }}>
            + Add a mark
          </button>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------ diagrams and hands-on */

/**
 * A list edited as lines of text ("Label | detail"). It keeps what's typed
 * (half-typed lines included) and hands the parsed list up on every change.
 */
function LinesField({ id, title, hint, initial, rows = 5, onLines }: {
  id: string; title: string; hint: string; initial: string; rows?: number; onLines: (lines: string[][]) => void;
}) {
  const [text, setText] = useState(initial);
  const box = useRef<HTMLTextAreaElement>(null);
  // Changed from outside (undo, "Use the suggested fix"): show it. Not while typing here
  // (the lines would be tidied under the cursor). Was: only read when the panel opened.
  useEffect(() => { if (document.activeElement !== box.current) setText(initial); }, [initial]);
  return (
    <div>
      <label className={label} htmlFor={id}>{title}</label>
      <textarea ref={box} id={id} rows={Math.max(rows, text.split('\n').length + 1)} className={`${input} font-mono text-xs`} value={text} placeholder={hint}
        onChange={(e) => {
          setText(e.target.value);
          onLines(e.target.value.split('\n').map((l) => l.split(/\s*(?:\||→|->)\s*/).map((c) => c.trim())).filter((c) => c[0]));
        }} />
      <p className="text-xs text-slate-500 mt-1">{hint}</p>
    </div>
  );
}
type Col = { name: string; w?: string };
/**
 * A list as a small table to type in: a row for each thing, a box for each part of it. It keeps what's typed (a row not
 * filled in yet included) and hands the filled rows up on every change. A list pasted in fills the rows from there down.
 */
function RowsField({ title, cols: given, rows, max = 8, heads, headed, grow, add = 'Add a row', onRows }: {
  title: string; cols: Col[]; rows: string[][]; max?: number;
  /** Names over the columns, to edit (a compare table's) */
  heads?: { value: string[]; onChange: (v: string[]) => void };
  /** The first row is the header */
  headed?: boolean;
  /** More columns can be added */
  grow?: boolean;
  add?: string;
  onRows: (rows: string[][]) => void;
}) {
  const [cells, setCells] = useState(rows);
  const [extra, setExtra] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const cols = [...given, ...Array.from({ length: extra }, (_, k) => ({ name: `Column ${given.length + k + 1}` }) as Col)];
  // Changed from outside (undo, a fix): show it. Not while typing here, where a row half filled in would go
  const now = JSON.stringify(rows);
  useEffect(() => {
    const at = document.activeElement;
    if (at?.tagName === 'TEXTAREA' && box.current?.contains(at)) return;
    setCells(JSON.parse(now)); setExtra(0);
  }, [now]);
  const put = (next: string[][]) => {
    setCells(next);
    // (a cell can't hold the marks that part the cells in a table's own words)
    onRows(next.map((r) => r.map((c) => c.replace(/\s*[|\n]\s*/g, ' ').trim())).filter((r) => (headed ? r.some(Boolean) : r[0])).slice(0, max));
  };
  const write = (i: number, k: number, v: string) => put(cells.map((r, j) => (j === i ? Object.assign([...r], { [k]: v }) : r)).map((r) => Array.from(r, (c) => c ?? '')));
  const paste = (e: React.ClipboardEvent, i: number, k: number) => {
    const lines = e.clipboardData.getData('text').split(/\r?\n/).filter((l) => l.trim());
    if (lines.length < 2) return;
    e.preventDefault();
    const next = cells.map((r) => [...r]);
    lines.slice(0, max - i).forEach((line, n) => {
      const parts = line.split(/\t|\s*\|\s*/);
      const row = (next[i + n] ??= cols.map(() => ''));
      parts.slice(0, cols.length - k).forEach((c, m) => { row[k + m] = c.trim(); });
    });
    put(next.map((r) => Array.from(r, (c) => c ?? '')));
  };
  const focusCell = (i: number, k: number) => setTimeout(() => box.current?.querySelector<HTMLTextAreaElement>(`[data-cell="${i}-${k}"]`)?.focus(), 0);
  const template = { gridTemplateColumns: `${cols.map((c) => `minmax(0, ${c.w ?? '1fr'})`).join(' ')} 1.5rem` };
  const cell = `${input} min-h-9 resize-none field-sizing-content leading-snug !px-2`;
  return (
    <div ref={box} data-rows>
      <span className={label}>{title}</span>
      <div className="flex flex-col gap-1.5">
        {heads ? (
          <div className="grid gap-1.5" style={template}>
            {cols.map((c, k) => <textarea key={k} rows={1} className={`${cell} font-bold`} aria-label={`${c.name} heading`} placeholder={`${c.name} heading`} value={heads.value[k] ?? ''}
              onChange={(e) => heads.onChange(cols.map((_, j) => (j === k ? e.target.value.replace(/\n/g, ' ') : heads.value[j] ?? '')))} />)}
          </div>
        ) : !headed && cols.length > 1 && (
          <div className="grid gap-1.5 text-xs text-slate-600" style={template} aria-hidden>{cols.map((c) => <span key={c.name} className="truncate px-0.5">{c.name}</span>)}</div>
        )}
        {cells.map((r, i) => (
          <div key={i} className="group/row grid gap-1.5 items-start" style={template}>
            {cols.map((c, k) => (
              <textarea key={k} rows={1} data-cell={`${i}-${k}`} className={`${cell} ${headed && i === 0 ? 'font-bold' : ''}`} value={r[k] ?? ''} aria-label={`${c.name}, row ${i + 1}`} placeholder={cols.length === 1 ? c.name : ''}
                onChange={(e) => write(i, k, e.target.value)} onPaste={(e) => paste(e, i, k)}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter') return;
                  e.preventDefault();   // (Enter goes to the row below, and makes one after the last)
                  if (i + 1 >= cells.length) { if (cells.length >= max) return; setCells([...cells, cols.map(() => '')]); }
                  focusCell(i + 1, k);
                }} />
            ))}
            <button className="h-9 text-slate-500 hover:text-red-700 disabled:opacity-0" disabled={cells.length <= 1} aria-label={`Remove row ${i + 1}`} title="Remove this row"
              onClick={() => put(cells.filter((_, j) => j !== i))}>✕</button>
          </div>
        ))}
        <div className="flex gap-1.5">
          {cells.length < max && <button className={small} onClick={() => { setCells([...cells, cols.map(() => '')]); focusCell(cells.length, 0); }}>+ {add}</button>}
          {grow && cols.length < 5 && <button className={small} onClick={() => { setExtra(extra + 1); focusCell(0, cols.length); }}>+ Add a column</button>}
        </div>
      </div>
    </div>
  );
}
const numOr = (v: string | undefined) => (v !== undefined && v !== '' && Number.isFinite(Number(v)) ? Number(v) : undefined);
const join = (...cols: (string | number | undefined)[]) => {
  const out = cols.map((c) => (c === undefined ? '' : String(c)));
  while (out.length > 1 && !out[out.length - 1]) out.pop();
  return out.join(' | ');
};

type Update = (patch: Partial<SlideElement>) => void;

/** "3/4" or "1 1/2" as a number (a number line's point typed without its place) */
const fractionValue = (s: string): number | undefined => {
  const f = parseFraction(s ?? '');
  return f ? f.whole + f.top / f.bottom : numOr(s);
};

/** What each kind of diagram's rows hold: the cells' names, how wide each is, and the most rows it draws */
const ROWS: Record<Exclude<DiagramElement['kind'], 'shape' | 'table'>, { title: string; cols: Col[] }> = {
  steps: { title: 'Steps', cols: [{ name: 'Step' }, { name: 'Detail' }] },
  cycle: { title: 'Steps round the circle', cols: [{ name: 'Step' }, { name: 'Detail' }] },
  timeline: { title: 'Moments', cols: [{ name: 'When' }, { name: 'What happened', w: '1.6fr' }] },
  compare: { title: 'The table', cols: [{ name: 'Left' }, { name: 'Right' }] },
  sizes: { title: 'Sizes', cols: [{ name: 'Label' }, { name: 'Value', w: '4.5rem' }, { name: 'Note' }] },
  numberline: { title: 'Points', cols: [{ name: 'Written (3/4)' }, { name: 'Where', w: '4.5rem' }, { name: 'Note' }] },
  fraction: { title: 'Fractions', cols: [{ name: 'Fraction (3/4)' }, { name: 'Note' }] },
  graph: { title: 'Points', cols: [{ name: 'x', w: '3.2rem' }, { name: 'y', w: '3.2rem' }, { name: 'Name' }, { name: 'Line' }] },
  worked: { title: 'Lines of working', cols: [{ name: 'The line' }, { name: 'Why' }] },
  area: { title: 'Written under it', cols: [{ name: '3 × 4 = 12' }] },
  clock: { title: 'Clocks', cols: [{ name: 'Time (3:45)' }, { name: 'How it’s said' }] },
  money: { title: 'Coins and notes', cols: [{ name: 'On it (25¢)' }, { name: 'How many', w: '5rem' }, { name: 'Note' }] },
};
const cellsOf = (el: DiagramElement): string[][] => el.items.map((i) => {
  const s = (v: string | number | undefined) => (v === undefined ? '' : String(v));
  switch (el.kind) {
    case 'sizes': case 'numberline': return [i.label, s(i.value), s(i.detail)];
    case 'money': return [i.label, s(i.value ?? 1), s(i.detail)];
    case 'table': return i.label.split('|').map((c) => c.trim());
    case 'graph': return [s(i.x), s(i.value), i.label === `(${i.x}, ${i.value})` ? '' : i.label, s(i.line)];
    case 'area': return [i.label];
    default: return [i.label, s(i.detail)];
  }
});

/** A diagram's contents, laid out like what's on the slide: a row for each, a box for each cell. (Was: one box of text with | between.) */
function DiagramRows({ el, set }: { el: DiagramElement; set: (patch: Partial<DiagramElement>) => void }) {
  const rows = cellsOf(el);
  if (el.kind === 'table') {
    const wide = Math.max(2, ...rows.map((r) => r.length));
    return <RowsField title="The table (its first row is the header)" cols={Array.from({ length: wide }, (_, k) => ({ name: `Column ${k + 1}` }))} rows={rows} headed grow
      onRows={(r) => {
        const last = Math.max(1, ...r.map((c) => c.findLastIndex((x) => x) + 1));   // (a column nobody wrote in isn't one)
        set({ items: r.slice(0, 8).map((c) => ({ label: c.slice(0, last).join(' | ') })) });
      }} />;
  }
  const spec = ROWS[el.kind as keyof typeof ROWS];
  return (
    <RowsField title={spec.title} cols={spec.cols} rows={rows} max={el.kind === 'graph' ? 12 : 8}
      heads={el.kind === 'compare' ? { value: [el.columns?.[0] ?? '', el.columns?.[1] ?? ''], onChange: (c) => set({ columns: c[0] || c[1] ? [c[0], c[1]] : undefined }) } : undefined}
      onRows={(r) => set({
        items: r.map((c) => (el.kind === 'sizes' ? { label: c[0], value: numOr(c[1]) ?? 1, detail: c[2] || undefined }
          : el.kind === 'numberline' ? { label: c[0], value: numOr(c[1]) ?? fractionValue(c[0]) ?? 0, detail: c[2] || undefined }
          : el.kind === 'money' ? { label: c[0], value: numOr(c[1]) ?? 1, detail: c[2] || undefined }
          : el.kind === 'graph' ? { x: numOr(c[0]) ?? 0, value: numOr(c[1]) ?? 0, label: c[2] || `(${numOr(c[0]) ?? 0}, ${numOr(c[1]) ?? 0})`, ...(c[3] ? { line: c[3] } : {}) }
          : { label: c[0], detail: c[1] || undefined })),
      })} />
  );
}

export function DiagramFields({ el, update }: { el: DiagramElement; update: Update }) {
  const set = (patch: Partial<DiagramElement>) => update(patch as Partial<SlideElement>);
  return (
    <>
      {el.kind === 'numberline' && (
        <div className="grid grid-cols-3 gap-2">
          {([['from', 'From', 0], ['to', 'To', 1], ['parts', 'Parts per whole', 1]] as const).map(([k, name, dflt]) => (
            <div key={k}>
              <label className={label}>{name}</label>
              <input className={input} type="number" value={el[k] ?? dflt} onChange={(e) => set({ [k]: e.target.value === '' ? undefined : Number(e.target.value) } as Partial<DiagramElement>)} />
            </div>
          ))}
        </div>
      )}
      {el.kind === 'area' && (
        <div className="grid grid-cols-3 gap-2">
          {([['from', 'Rows', 3], ['to', 'Columns', 4], ['parts', 'Shaded', undefined]] as const).map(([k, name, dflt]) => (
            <div key={k}>
              <label className={label}>{name}</label>
              <input className={input} type="number" min={k === 'parts' ? 0 : 1} max={k === 'parts' ? 900 : 30} placeholder={k === 'parts' ? 'all' : undefined} value={el[k] ?? dflt ?? ''} onChange={(e) => set({ [k]: e.target.value === '' ? undefined : Number(e.target.value) } as Partial<DiagramElement>)} />
            </div>
          ))}
        </div>
      )}
      {el.kind === 'money' && (
        <div>
          <label className={label}>Written under them (the total)</label>
          <input className={input} value={el.unit ?? ''} maxLength={12} placeholder="$1.35" onChange={(e) => set({ unit: e.target.value || undefined })} />
        </div>
      )}
      {el.kind === 'graph' && (
        <>
          <div className="grid grid-cols-2 gap-2">
            {[0, 1].map((i) => (
              <input key={i} className={input} placeholder={i ? 'Up the side (y) is…' : 'Along the bottom (x) is…'} value={el.columns?.[i] ?? ''}
                onChange={(e) => { const c: [string, string] = [el.columns?.[0] ?? '', el.columns?.[1] ?? '']; c[i] = e.target.value; set({ columns: c[0] || c[1] ? c : undefined }); }} />
            ))}
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-600">
            <input type="checkbox" checked={!!el.connect} onChange={(e) => set({ connect: e.target.checked || undefined })} /> Join the points with a line
          </label>
        </>
      )}
      {el.kind === 'shape' ? <ShapeRows el={el} set={set} /> : <DiagramRows key={el.kind} el={el} set={set} />}
      {el.kind === 'sizes' && (
        <div>
          <label className={label}>Unit</label>
          <input className={input} value={el.unit ?? ''} placeholder="lbs, feet" onChange={(e) => set({ unit: e.target.value || undefined })} />
        </div>
      )}
      <div>
        <label className={label}>Description</label>
        <textarea rows={2} className={input} value={el.alt ?? ''} placeholder="Blank: made from the items" onChange={(e) => set({ alt: e.target.value || undefined })} />
      </div>
    </>
  );
}

/** The parts of a box that can have their own colour, by name, and the colour each has in the lesson already */
export function colorParts(el: SlideElement): { names: string[]; parts: (string | undefined)[] } {
  if (el.type === 'chart') return { names: el.kind === 'line' ? ['The line'] : el.bars.map((b) => b.label), parts: el.bars.map((b) => b.color) };
  if (el.type === 'diagram') {
    return {
      names: el.kind === 'compare' ? [el.columns?.[0] || 'Left column', el.columns?.[1] || 'Right column']
        : el.kind === 'table' ? ['The header'] : el.kind === 'area' || el.kind === 'worked' ? ['The colour']
        : el.kind === 'money' ? []
        : el.kind === 'graph' ? [...new Set(el.items.map((i) => i.line ?? ''))].map((l, k) => l || `Line ${k + 1}`)
        : el.items.map((i) => i.label.split('|')[0].trim() || 'Item'),
      parts: el.items.map((i) => i.color),
    };
  }
  if (el.type === 'activity' && (el.kind === 'sort' || el.kind === 'cards' || el.kind === 'match')) {
    return { names: el.kind === 'sort' ? (el.groups ?? []) : (el.items ?? []).map((it) => it.text), parts: [] };
  }
  return { names: [], parts: [] };
}

/**
 * A box's own colours (charts, diagrams, hands-on): one swatch per part (a column, a group, a bar…), in order.
 * A part not given one keeps the usual colour. (Was: always blue, then orange, then green…)
 */
export function ColorsField({ el, names, parts = [], update, bare }: {
  el: { colors?: string[] }; names: string[]; parts?: (string | undefined)[]; update: Update;
  /** Only the swatches (the settings row above the slide; each one's name on hover) */
  bare?: boolean;
}) {
  const list = names.slice(0, 8);
  if (!list.length) return null;
  const setAt = (i: number, c: string) => {
    const next = Array.from({ length: Math.max(el.colors?.length ?? 0, i + 1) }, (_, k) => el.colors?.[k] ?? '');
    next[i] = c;
    while (next.length && !next[next.length - 1]) next.pop();
    update({ colors: next.length ? next : undefined } as Partial<SlideElement>);
  };
  const colorOf = (i: number) => (/^#[0-9a-f]{6}$/i.test(colorAt(el, i, parts[i])) ? colorAt(el, i, parts[i]) : colorAt(el, i));
  if (bare) {
    return (
      <div className="flex items-center gap-1.5" data-colors>
        {list.map((n, i) => <input key={i} type="color" value={colorOf(i)} onChange={(e) => setAt(i, e.target.value)} className="swatch" title={`Colour for ${n}`} aria-label={`Colour for ${n}`} />)}
      </div>
    );
  }
  return (
    <div data-colors>
      <div className="flex items-center justify-between">
        <label className={label}>Colours</label>
        {!!el.colors?.length && <button className="text-xs text-slate-500 hover:text-slate-800 underline" onClick={() => update({ colors: undefined } as Partial<SlideElement>)}>Usual colours</button>}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {list.map((n, i) => (
          <label key={i} className="flex items-center gap-1 rounded-md border border-slate-300 bg-white pl-1 pr-2 py-0.5 text-xs text-slate-700 max-w-full" title={`Colour for ${n}`}>
            <input type="color" value={colorOf(i)} onChange={(e) => setAt(i, e.target.value)} className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0" aria-label={`Colour for ${n}`} />
            <span className="truncate max-w-[8rem]">{n}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

/** A shapes box, one row per shape (up to 4): which shape, what's written under it, and for an angle, how many degrees */
function ShapeRows({ el, set }: { el: DiagramElement; set: (patch: Partial<DiagramElement>) => void }) {
  const items = el.items.slice(0, 4);
  const put = (i: number, patch: Partial<DiagramElement['items'][number]>) => set({ items: items.map((it, k) => (k === i ? { ...it, ...patch } : it)) });
  const names = [...SHAPES.map(([n]) => n), 'angle'];
  return (
    <div data-shape-rows>
      <label className={label}>Shapes (up to 4)</label>
      <div className="flex flex-col gap-2">
        {items.map((it, i) => {
          const angle = isAngle(it.label);
          const deg = Math.max(1, Math.min(180, Math.round(it.value ?? 90)));
          return (
            <div key={i} className="rounded-md border border-slate-300 p-1.5 flex flex-col gap-1">
              <div className="flex gap-1">
                <select className={input} value={names.includes(it.label.toLowerCase()) ? it.label.toLowerCase() : 'custom'} aria-label={`Shape ${i + 1}`}
                  onChange={(e) => {
                    const n = e.target.value;
                    if (n === 'angle') put(i, { label: 'angle', value: deg, detail: angleName(deg) });
                    else put(i, { label: n, value: undefined, detail: SHAPES.find(([x]) => x === n)?.[1] });
                  }}>
                  {names.map((n) => <option key={n} value={n}>{n[0].toUpperCase() + n.slice(1)}</option>)}
                  {!names.includes(it.label.toLowerCase()) && <option value="custom">{it.label}</option>}
                </select>
                <button className={`${small} text-red-600`} disabled={items.length <= 1} aria-label={`Remove shape ${i + 1}`} onClick={() => set({ items: items.filter((_, k) => k !== i) })}>✕</button>
              </div>
              {angle && (
                <div className="flex items-center gap-2">
                  <input type="range" min={1} max={180} value={deg} className="flex-1 accent-cyan-600" aria-label="Degrees"
                    onChange={(e) => { const d = Number(e.target.value); put(i, { value: d, detail: !it.detail || /an? (acute|right|obtuse|straight) angle/.test(it.detail) ? angleName(d) : it.detail }); }} />
                  <input type="number" min={1} max={180} value={deg} className={`${input} !w-16`} aria-label="Degrees (number)"
                    onChange={(e) => { const d = Math.max(1, Math.min(180, Math.round(Number(e.target.value)) || 1)); put(i, { value: d, detail: !it.detail || /an? (acute|right|obtuse|straight) angle/.test(it.detail) ? angleName(d) : it.detail }); }} />
                  <span className="text-xs text-slate-500">°</span>
                </div>
              )}
              <input className={input} placeholder="Written under it (optional)" value={it.detail ?? ''} onChange={(e) => put(i, { detail: e.target.value || undefined })} />
            </div>
          );
        })}
        {items.length < 4 && (
          <div className="flex gap-1">
            <button className={small} onClick={() => set({ items: [...items, { label: 'square', detail: '4 equal sides' }] })}>+ Add a shape</button>
            <button className={small} onClick={() => set({ items: [...items, { label: 'angle', value: 45, detail: angleName(45) }] })}>+ Add an angle</button>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * The explore box's spots: a name, what the learner finds out, and where it is.
 * "Place" then a click on the picture puts it there (like a laser mark).
 * (was: typed as "Name | fact | x | y" lines)
 */
function SpotRows({ el, set, placing, onPlace }: {
  el: ActivityElement; set: (patch: Partial<ActivityElement>) => void; placing: number | null; onPlace?: (index: number | null) => void;
}) {
  const items = el.items ?? [];
  const change = (i: number, patch: Partial<NonNullable<ActivityElement['items']>[number]>) => set({ items: items.map((it, j) => (j === i ? { ...it, ...patch } : it)) });
  return (
    <div>
      <label className={label}>Spots (up to 8)</label>
      <div className="flex flex-col gap-2">
        {items.map((it, i) => (
          <div key={i} className="flex flex-col gap-1 border border-slate-200 rounded-md p-1.5">
            <div className="flex gap-1 items-center">
              <span className="w-5 h-5 shrink-0 rounded-full bg-orange-500 text-white text-xs font-bold flex items-center justify-center">{i + 1}</span>
              <input className={input} value={it.text} placeholder="Name (Whiskers)" onChange={(e) => change(i, { text: e.target.value })} />
              <button className={`${small} ${placing === i ? '!bg-orange-500 !text-white hover:!bg-orange-600' : ''}`} onClick={() => onPlace?.(placing === i ? null : i)}>
                {placing === i ? 'Click the picture…' : 'Place'}
              </button>
              <button className={`${small} text-red-600`} aria-label={`Remove spot ${i + 1}`}
                onClick={() => { onPlace?.(null); set({ items: items.filter((_, j) => j !== i) }); }}>✕</button>
            </div>
            <input className={input} value={it.back ?? ''} placeholder="What they find out (They taste the water)" onChange={(e) => change(i, { back: e.target.value || undefined })} />
          </div>
        ))}
        {items.length < 8 && (
          <button className={`${small} self-start`} onClick={() => { set({ items: [...items, { text: 'New spot', x: 50, y: 50 }] }); onPlace?.(items.length); }}>
            + Add a spot
          </button>
        )}
      </div>
    </div>
  );
}

export function ActivityFields({ el, update, placing = null, onPlace, onPickPicture }: { el: ActivityElement; update: Update; placing?: number | null; onPlace?: (index: number | null) => void; onPickPicture?: () => void }) {
  // Editing the answer key marks it as the person's: the answer check then suggests, never changes it
  const set = (patch: Partial<ActivityElement>) =>
    update(('items' in patch || 'groups' in patch || 'slider' in patch ? { ...patch, keyByPerson: true } : patch) as Partial<SlideElement>);
  const items = el.items ?? [];
  return (
    <>
      <p className="text-xs text-slate-600 bg-slate-100 border border-slate-300 rounded-md px-2 py-1.5">
        A hands-on box. In the lesson the professor says its spoken words (what to do), then waits until the learner has done it
        (a pointing hand shows how). It should use what this slide teaches.
      </p>
      <AnswerCheck el={el} set={set} />
      <div>
        <label className={label}>Instruction shown on the box</label>
        <input className={input} value={el.prompt ?? ''} placeholder="Drag each fish to where it came from" onChange={(e) => set({ prompt: e.target.value || undefined })} />
      </div>
      {el.kind === 'sort' && (
        <>
          <LinesField id="act-groups" title="Groups (2 to 4, one per line)" hint="One group name per line" rows={3}
            initial={(el.groups ?? []).join('\n')} onLines={(l) => set({ groups: l.slice(0, 4).map((c) => c[0]) })} />
          <LinesField id="act-items" title="Items (up to 8)" hint="Item → Group name (or the group's number, from 1)"
            initial={items.map((i) => `${i.text} → ${el.groups?.[i.group ?? 0] ?? ''}`).join('\n')}
            onLines={(l) => set({ items: l.slice(0, 8).map((c) => {
              const byName = (el.groups ?? []).findIndex((g) => g.toLowerCase() === (c[1] ?? '').toLowerCase());
              const n = numOr(c[1]);
              return { text: c[0], group: byName >= 0 ? byName : n !== undefined ? Math.max(0, n - 1) : 0 };
            }) })} />
        </>
      )}
      {el.kind === 'order' && (
        <RowsField title="Steps, in the RIGHT order (they're shuffled for the learner)" cols={[{ name: 'Step' }]} add="Add a step"
          rows={items.map((i) => [i.text])} onRows={(r) => set({ items: r.map((c) => ({ text: c[0] })) })} />
      )}
      {el.kind === 'cards' && (
        <RowsField title="Cards (up to 8)" cols={[{ name: 'Front (the guess)' }, { name: 'Back (the answer)' }]} add="Add a card"
          rows={items.map((i) => [i.text, i.back ?? ''])} onRows={(r) => set({ items: r.map((c) => ({ text: c[0], back: c[1] || undefined })) })} />
      )}
      {el.kind === 'answer' && (
        <LinesField id="act-answers" title="Questions (up to 8), each with its answer" hint="Question | Answer | another answer that counts… (3/4 and 0.75 count as the same anyway)"
          initial={items.map((i) => join(i.text, ...(i.back ?? '').split('|').map((x) => x.trim()))).join('\n')}
          onLines={(l) => set({ items: l.slice(0, 8).map((c) => ({ text: c[0], back: c.slice(1).filter(Boolean).join(' | ') || undefined })) })} />
      )}
      {el.kind === 'blank' && (
        <>
          <LinesField id="act-blanks" title="Sentences (up to 8), each with its missing word" hint="Sentence with ___ for the gap | the word | another that counts…"
            initial={items.map((i) => join(i.text, ...(i.back ?? '').split('|').map((x) => x.trim()))).join('\n')}
            onLines={(l) => set({ items: l.slice(0, 8).map((c) => ({ text: c[0], back: c.slice(1).filter(Boolean).join(' | ') || undefined })) })} />
          <LinesField id="act-bank" title="Word bank: extra wrong words (optional)" hint="One per line. With some, learners tap a word; with none, they type it" rows={3}
            initial={(el.groups ?? []).join('\n')} onLines={(l) => set({ groups: l.length ? l.slice(0, 8).map((c) => c[0]) : undefined })} />
        </>
      )}
      {el.kind === 'match' && (
        <RowsField title="Pairs (2 to 6)" cols={[{ name: 'The word' }, { name: 'What goes with it' }]} max={6} add="Add a pair"
          rows={items.map((i) => [i.text, i.back ?? ''])} onRows={(r) => set({ items: r.map((c) => ({ text: c[0], back: c[1] || undefined })) })} />
      )}
      {el.kind === 'hotspots' && (
        <>
          <PictureField src={el.src} title="Picture" onPick={onPickPicture} onSrc={(src) => set({ src })} />
          <SpotRows el={el} set={set} placing={placing} onPlace={onPlace} />
        </>
      )}
      {el.kind === 'slider' && (
        <>
          <div className="grid grid-cols-2 gap-2">
            <input className={input} placeholder="Label (Age)" value={el.slider?.label ?? ''} onChange={(e) => set({ slider: { ...sliderOf(el), label: e.target.value } })} />
            <input className={input} placeholder="Unit (years)" value={el.slider?.unit ?? ''} onChange={(e) => set({ slider: { ...sliderOf(el), unit: e.target.value || undefined } })} />
            <input className={input} type="number" placeholder="From" value={el.slider?.min ?? 0} onChange={(e) => set({ slider: { ...sliderOf(el), min: Number(e.target.value) || 0 } })} />
            <input className={input} type="number" placeholder="To" value={el.slider?.max ?? 10} onChange={(e) => set({ slider: { ...sliderOf(el), max: Number(e.target.value) || 0 } })} />
          </div>
          <PictureField src={el.src} title="Picture (optional: it grows with the scale)" onPick={onPickPicture} onSrc={(src) => set({ src })} />
          <LinesField id="act-stops" title="Stops (2 to 8): what shows from each value up" hint="At value | what it says | picture scale (0.1 to 3, optional)"
            initial={(el.slider?.stops ?? []).map((st) => join(st.at, st.text, st.scale)).join('\n')}
            onLines={(l) => set({ slider: { ...sliderOf(el), stops: l.slice(0, 8).map((c) => ({ at: numOr(c[0]) ?? 0, text: c[1] ?? '', scale: numOr(c[2]) })).filter((st) => st.text).sort((a, b) => a.at - b.at) } })} />
        </>
      )}
    </>
  );
}
/**
 * A hands-on box's picture: what it is now, "Choose from the library" (the Pictures panel: this lesson's pictures,
 * free ones, an upload), or an address typed in. (Was: an address only.)
 */
function PictureField({ src, title, onPick, onSrc }: { src?: string; title: string; onPick?: () => void; onSrc: (src: string | undefined) => void }) {
  const [typing, setTyping] = useState(false);
  return (
    <div data-activity-picture>
      <label className={label}>{title}</label>
      <div className="flex items-center gap-2">
        {src
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={src} alt="" className="w-20 h-14 object-contain rounded-md bg-slate-100 border border-slate-300" />
          : <span className="w-20 h-14 rounded-md bg-slate-100 border border-dashed border-slate-400 text-xs text-slate-600 flex items-center justify-center">No picture</span>}
        <div className="flex flex-col gap-1 items-start">
          {onPick && <button className={small} onClick={onPick}><Icon name="image" size={13} /> Choose from the library</button>}
          <button className="text-xs text-slate-500 hover:text-slate-800 underline" onClick={() => setTyping((v) => !v)}>{typing ? 'Done' : 'Or type an address'}</button>
        </div>
      </div>
      {typing && <input className={`${input} mt-1`} value={src ?? ''} placeholder="https://… or /canvas-sample/plant.svg" onChange={(e) => onSrc(e.target.value || undefined)} />}
    </div>
  );
}

/** The answer check's result for this box (made on save, against the knowledge base). */
function AnswerCheck({ el, set }: { el: ActivityElement; set: (patch: Partial<ActivityElement>) => void }) {
  if (!activityReady(el)) return null;
  const ac = el.answerCheck;
  const current = !!ac && ac.from === answerBasis(el);
  if (!current) {
    return <p className="text-xs text-slate-500">Answers: checked against the knowledge base when you save.</p>;
  }
  const fixedList = !!ac.fixed?.length && (
    <ul className="mt-1 list-disc pl-4 text-slate-600">{ac.fixed!.map((f, i) => <li key={i}>{f}</li>)}</ul>
  );
  if (ac.ok) {
    const unseen = !!ac.fixed?.length && !ac.fixesSeen && !ac.byPerson;
    return (
      <div className={`text-xs rounded-md px-2 py-1.5 border ${unseen ? 'text-emerald-900 bg-emerald-50 border-emerald-400' : 'text-emerald-700 bg-emerald-50 border-emerald-200'}`} data-answer-ok>
        ✓ {ac.byPerson ? 'You said the answers look right.' : 'Answers checked against the knowledge base.'}
        {!!ac.fixed?.length && <><span className="block mt-1 font-semibold">{unseen ? 'The AI fixed these answers. Have a look:' : 'Fixed by the AI:'}</span>{fixedList}</>}
        {unseen && (
          <button className={`${small} mt-1.5`} onClick={() => set({ answerCheck: { ...ac, fixesSeen: true } })}>OK, looks good</button>
        )}
      </div>
    );
  }
  const sg = ac.suggested;
  const useFix = () => {
    if (!sg) return;
    const fixed = { ...el, items: sg.items ?? el.items, slider: sg.slider ?? el.slider };
    const notes = (ac.notes ?? []).filter((n) => !sg.notes.includes(n));
    // one undo step: the key and its check together (the check now covers the fixed key)
    set({
      items: fixed.items, slider: fixed.slider,
      answerCheck: { from: answerBasis(fixed), ok: notes.length === 0, notes, fixed: [...(ac.fixed ?? []), ...sg.says], fixesSeen: true },
    });
  };
  return (
    <div className="text-xs text-amber-800 bg-amber-50 border border-amber-300 rounded-md px-2 py-1.5" data-answer-warning>
      <b>⚠ Check the answers.</b> The knowledge base doesn&apos;t back these up. Finn won&apos;t try this box until they&apos;re right.
      <ul className="mt-1 list-disc pl-4">{(ac.notes ?? []).map((n, i) => <li key={i}>{n}</li>)}</ul>
      {!!ac.fixed?.length && <><span className="block mt-1 font-semibold text-slate-600">Fixed by the AI:</span>{fixedList}</>}
      <p className="mt-1 text-slate-600">Fix them below (they&apos;re checked again on save), or:</p>
      <div className="mt-1 flex flex-wrap gap-1.5">
        {sg && (
          <button className="px-2 py-1 rounded-md bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold" onClick={useFix}
            title={sg.says.join('\n')}>
            Use the suggested fix{sg.notes.length > 1 ? `es (${sg.notes.length})` : ''}
          </button>
        )}
        <button className={small} onClick={() => set({ answerCheck: { from: answerBasis(el), ok: true, byPerson: true, fixed: ac.fixed, fixesSeen: true } })}>
          Answers look right
        </button>
      </div>
    </div>
  );
}
const sliderOf = (el: ActivityElement): NonNullable<ActivityElement['slider']> => el.slider ?? { label: '', min: 0, max: 10, stops: [] };
