'use client';

import Icon from '@/components/Icon';
import type { ChartElement, SlideElement, TextStyle } from '@/lib/canvas/types';
import type { Warning } from '@/lib/canvas/checks';
import type { BoxPart } from '@/lib/canvas/boxParts';
import { AiBadge } from './AiBadge';
import { ActivityFields, ColorsField, DescribeButton, DiagramFields, LaserMarks } from './BoxFields';
import GrowText from './GrowText';
import { hint, input, label, small } from './ui';

// The side panel with a box selected: one part of its settings at a time. Its other parts are a click away in the row
// above the slide (BoxRow.tsx). (Was: all four in one long, folding list. With nothing selected: SlideInspector.tsx.)

function Num({ name, value, onChange, min = 0, max = 100 }: { name: string; value: number; onChange: (v: number) => void; min?: number; max?: number }) {
  return (
    <label className="block">
      <span className={label}>{name}</span>
      <input type="number" step={0.5} min={min} max={max} value={Math.round(value * 100) / 100} className={input}
        onChange={(e) => { const v = Number(e.target.value); if (Number.isFinite(v)) onChange(Math.min(max, Math.max(min, v))); }} />
    </label>
  );
}

export function ElementInspector({
  el,
  order,
  update,
  warnings,
  placing,
  onPlacePointer,
  about,
  onPickPicture,
  part,
}: {
  el: SlideElement;
  /** Which of its settings to show (the row above the slide picks it: components/editor/BoxRow.tsx) */
  part: BoxPart;
  /** A hands-on box's picture (explore, slider): opens the picture library to choose one */
  onPickPicture?: () => void;
  /** The lesson and the slide's topic (context for "Describe it") */
  about?: { lessonTitle?: string; topic?: string };
  /** The laser mark being placed (click on the slide to put it), if any */
  placing?: number | null;
  onPlacePointer?: (index: number | null) => void;
  /** 1-based speaking position, or null when silent */
  order: number | null;
  update: (patch: Partial<SlideElement>) => void;
  warnings: Warning[];
}) {
  return (
    <div className="min-h-full flex flex-col gap-4" data-inspector="element" data-part={part}>
      {/* (the answer check's ⚠ is in the hands-on box's own panel below) */}
      {warnings.filter((w) => w.kind !== 'answers').map((w, i) => (
        <p key={i} className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-2">⚠ {w.message}</p>
      ))}

      {part === 'shows' && (
      el.type === 'text' ? (
        <>
          <div className="flex-1 max-h-[26rem] flex flex-col">
            <label className={label} htmlFor="inspector-text">Shown text</label>
            <GrowText id="inspector-text" minRows={4} value={el.text} onChange={(e) => update({ text: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className={label}>Style</label>
              <select className={input} value={el.style} onChange={(e) => update({ style: e.target.value as TextStyle })}>
                <option value="title">Title</option>
                <option value="body">Body</option>
                <option value="caption">Caption</option>
                <option value="bigNumber">Big number</option>
              </select>
            </div>
            <div>
              <label className={label}>Color</label>
              <input type="color" className="w-full h-9 p-1 rounded-md border border-slate-300 bg-white cursor-pointer" value={el.color ?? '#0f172a'} onChange={(e) => update({ color: e.target.value })} />
            </div>
          </div>
          <div>
            <span className={label}>Bold and alignment</span>
            <div className="grid grid-cols-4 rounded-md border border-slate-300 overflow-hidden divide-x divide-slate-300 text-sm">
              <button aria-pressed={!!el.bold} className={`h-9 font-bold ${el.bold ? 'bg-slate-900 text-white' : 'bg-white hover:bg-slate-100'}`} onClick={() => update({ bold: !el.bold || undefined })}>Bold</button>
              {(['left', 'center', 'right'] as const).map((a) => {
                const on = (el.align ?? 'left') === a;
                return <button key={a} aria-pressed={on} className={`h-9 capitalize ${on ? 'bg-slate-900 text-white' : 'bg-white hover:bg-slate-100'}`} onClick={() => update({ align: a })}>{a}</button>;
              })}
            </div>
          </div>
        </>
      ) : el.type === 'chart' ? (
        <>
          <div>
            <label className={label}>Kind</label>
            <select className={input} value={el.kind ?? 'bar'} onChange={(e) => update({ kind: e.target.value === 'bar' ? undefined : e.target.value as ChartElement['kind'] } as Partial<SlideElement>)}>
              <option value="bar">Bars (how big, how many)</option>
              <option value="line">Line (a change over time; label = when)</option>
              <option value="pie">Pie (parts of a whole)</option>
            </select>
          </div>
          <div>
            <label className={label}>{el.kind === 'line' ? 'Points' : el.kind === 'pie' ? 'Slices' : 'Bars'}</label>
            <div className="flex flex-col gap-1">
              {el.bars.map((b, i) => (
                <div key={i} className="flex gap-1">
                  <input className={input} value={b.label} placeholder="Label"
                    onChange={(e) => update({ bars: el.bars.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} />
                  <input className={`${input} w-24`} type="number" min={0} value={b.value}
                    onChange={(e) => update({ bars: el.bars.map((x, j) => (j === i ? { ...x, value: Math.max(0, Number(e.target.value) || 0) } : x)) })} />
                  <button className={`${small} text-red-600`} disabled={el.bars.length <= 1} aria-label={`Remove bar ${i + 1}`}
                    onClick={() => update({ bars: el.bars.filter((_, j) => j !== i) })}>✕</button>
                </div>
              ))}
              {el.bars.length < 6 && <button className={`${small} self-start`} onClick={() => update({ bars: [...el.bars, { label: 'New', value: 1 }] })}>+ Add a bar</button>}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className={label}>Unit</label>
              <input className={input} value={el.unit ?? ''} placeholder="lbs, %, years" onChange={(e) => update({ unit: e.target.value || undefined })} />
            </div>
          </div>
          <ColorsField el={el} names={el.kind === 'line' ? ['The line'] : el.bars.map((b) => b.label)} parts={el.bars.map((b) => b.color)} update={update} />
          <div>
            <label className={label}>Description</label>
            <GrowText fill={false} minRows={2} value={el.alt ?? ''} placeholder="What the chart shows" onChange={(e) => update({ alt: e.target.value || undefined })} />
          </div>
        </>
      ) : el.type === 'diagram' ? (
        <DiagramFields key={el.id} el={el} update={update} />
      ) : el.type === 'activity' ? (
        <ActivityFields key={el.id} el={el} update={update} placing={placing ?? null} onPlace={onPlacePointer} onPickPicture={onPickPicture} />
      ) : (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={el.src} alt="" className="w-full max-h-36 object-contain rounded-md bg-slate-100" />
          <div>
            <div className="flex flex-wrap items-center justify-between">
              <label className={label}>Description</label>
              {!!el.alt?.trim() && <DescribeButton src={el.src} hasText about={about} onDescribed={(alt) => update({ alt })} />}
            </div>
            <GrowText fill={false} className={!el.alt?.trim() && !el.silent ? '!border-amber-400 !bg-amber-50' : ''} value={el.alt ?? ''} placeholder="What the image shows" onChange={(e) => update({ alt: e.target.value })} />
            {/* none yet: a real button, right under the box (was: a small link by the label, easy to miss) */}
            {!el.alt?.trim() && <DescribeButton src={el.src} hasText={false} big about={about} onDescribed={(alt) => update({ alt })} />}
            {!el.alt?.trim() && (
              <p className="text-xs text-amber-800 mt-1">
                {el.silent
                  ? 'Optional for decoration. With one, screen readers can say what it shows and it can have a caption.'
                  : 'Needed: the AI writes what the professor says about this picture, its caption and its laser marks from it, and screen readers read it out.'}
              </p>
            )}
          </div>
          <div>
            <label className={label}>Caption <AiBadge show={el.captionByAI && !el.captionOff} /></label>
            <input
              className={input}
              value={el.caption ?? ''}
              disabled={el.captionOff}
              maxLength={120}
              placeholder={el.captionOff ? 'No caption' : 'Blank: the AI writes one from the description when you save'}
              onChange={(e) => update({ caption: e.target.value || undefined, captionByAI: undefined })}
            />
            <label className="flex items-center gap-2 text-xs text-slate-600 mt-1">
              <input type="checkbox" checked={!!el.captionOff} onChange={(e) => update({ captionOff: e.target.checked || undefined })} />
              No caption on this picture
            </label>
          </div>
          <div>
            <label className={label}>Credit</label>
            <input className={input} value={el.credit ?? ''} maxLength={200} placeholder="Who made it and its licence (a picture from outside)"
              onChange={(e) => update({ credit: e.target.value || undefined, ...(e.target.value ? {} : { creditUrl: undefined }) })} />
            <p className="text-xs text-slate-400 mt-0.5">Shown small on the picture and listed on the sources page. Filled in for free pictures (Pictures → Find free).</p>
          </div>
          <div>
            <label className={label}>Fit</label>
            <select className={input} value={el.fit ?? 'contain'} onChange={(e) => update({ fit: e.target.value as 'cover' | 'contain' })}>
              <option value="contain">Show the whole image</option>
              <option value="cover">Fill the box (crops edges)</option>
            </select>
          </div>
          {/* Crop: zoom in on a part of the picture, and which part stays in view */}
          <div data-crop>
            <label className={label}><Icon name="crop" size={13} /> Zoom in on a part</label>
            <div className="flex items-center gap-2">
              <input type="range" min={1} max={4} step={0.05} value={el.zoom ?? 1} aria-label="Zoom" className="flex-1 accent-slate-900"
                onChange={(e) => update({ zoom: Number(e.target.value) > 1.01 ? Number(e.target.value) : undefined } as Partial<SlideElement>)} />
              <span className="w-10 text-xs text-slate-600 tabular-nums text-right">{(el.zoom ?? 1).toFixed(1)}×</span>
            </div>
            {((el.zoom ?? 1) > 1 || el.fit === 'cover') && (
              <div className="grid grid-cols-2 gap-2 mt-1.5">
                {(['x', 'y'] as const).map((k) => (
                  <label key={k} className="text-xs text-slate-600">{k === 'x' ? 'Left ↔ right' : 'Top ↕ bottom'}
                    <input type="range" min={0} max={100} step={1} value={el.focus?.[k] ?? 50} aria-label={k === 'x' ? 'Which part, left to right' : 'Which part, top to bottom'} className="w-full accent-slate-900"
                      onChange={(e) => update({ focus: { x: el.focus?.x ?? 50, y: el.focus?.y ?? 50, [k]: Number(e.target.value) } } as Partial<SlideElement>)} />
                  </label>
                ))}
              </div>
            )}
            {(el.zoom || el.focus) && <button className="text-xs underline text-slate-600 mt-1" onClick={() => update({ zoom: undefined, focus: undefined } as Partial<SlideElement>)}>Show the whole picture again</button>}
            <p className="text-xs text-slate-400 mt-0.5">Laser-pointer marks move with the picture.</p>
          </div>
        </>
      ))}

      {part === 'says' && (
        <>
        <label className="flex items-center gap-2 text-sm text-slate-800">
          <input type="checkbox" checked={!!el.silent} onChange={(e) => update({ silent: e.target.checked || undefined })} />
          Silent {el.type === 'image' ? '(decoration: no audio, can sit behind text)' : '(titles, labels)'}
        </label>
        {!el.silent && (
          <>
            <p className="text-xs text-slate-500">
              {order
                ? <>Speaks <b>#{order}</b> on this slide.</>
                : el.type === 'image' && !el.alt?.trim()
                  ? 'Won’t speak yet: give it a description (the AI writes its words from that when you save), or type the words here.'
                  : 'Will speak once its words are written: the AI writes them when you save.'}
            </p>
            <div className="flex-[3] flex flex-col">
              <label className={label} htmlFor="inspector-say">Spoken words <AiBadge show={el.sayByAI} /></label>
              <GrowText
                id="inspector-say"
                minRows={5}
                value={el.say ?? ''}
                placeholder={el.type === 'text'
                  ? 'Leave blank: the AI writes this from the knowledge base when you save.'
                  : 'Leave blank: the AI writes this from the description when you save.'}
                onChange={(e) => update({ say: e.target.value || undefined, sayByAI: undefined })}
              />
            </div>
            <div className="flex-[2] flex flex-col">
              <label className={label} htmlFor="inspector-plain">Plain version (“simpler please”) <AiBadge show={el.plainByAI} /></label>
              <GrowText
                id="inspector-plain"
                minRows={3}
                value={el.plain ?? ''}
                placeholder="Leave blank: the AI writes it when you save."
                onChange={(e) => update({ plain: e.target.value || undefined, plainByAI: undefined })}
              />
            </div>
          </>
        )}
        </>
      )}

      {part === 'order' && !el.silent && (
        <>
            <div>
              <label className={label}>Queue number</label>
              <input
                type="number"
                min={1}
                className={input}
                value={el.queue ?? ''}
                placeholder="Blank: reading order"
                onChange={(e) => update({ queue: e.target.value === '' ? undefined : Math.max(1, Math.round(Number(e.target.value))) })}
              />
            </div>
            {/* (a hands-on box has its own spots to place; a laser on it would make no sense) */}
            {el.type !== 'activity' && <LaserMarks el={el} update={update} placing={placing ?? null} onPlace={onPlacePointer} />}
        </>
      )}

      {part === 'place' && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Num name="From the left" value={el.x} max={100 - el.w} onChange={(x) => update({ x })} />
            <Num name="From the top" value={el.y} max={100 - el.h} onChange={(y) => update({ y })} />
            <Num name="Width" value={el.w} min={3} max={100 - el.x} onChange={(w) => update({ w })} />
            <Num name="Height" value={el.h} min={3} max={100 - el.y} onChange={(h) => update({ h })} />
          </div>
          <p className={hint}>In % of the slide. Dragging the box or its corners does the same.</p>
        </>
      )}
    </div>
  );
}
