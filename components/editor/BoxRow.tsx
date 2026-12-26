'use client';

import type { ReactNode } from 'react';
import Icon from '@/components/Icon';
import { colorAt } from '@/components/canvas/palette';
import { ACTIVITY_KINDS, CHART_KINDS, DIAGRAM_KINDS, boxName, nth } from '@/lib/canvas/boxParts';
import type { Slide, SlideElement, TextStyle } from '@/lib/canvas/types';
import { AiBadge } from './AiBadge';
import { ColorsField, LaserMarks, colorParts } from './BoxFields';
import Menu from './Menu';
import { quick, quickUnder } from './ui';

/*
 * The settings row above the slide: the selected box's quick settings, changed right here (what kind it is, its
 * colours, when it's spoken, where the laser points, where it sits). Words that are typed are in the side panel
 * (Inspector.tsx). With nothing selected: the slide's own. Always the same height, so the slide never jumps.
 * (Was: buttons here that opened each setting in the side panel, one part at a time.)
 */
const Group = ({ title, help, children }: { title: ReactNode; help?: string; children: ReactNode }) => (
  <div className="h-[82px] shrink-0 px-3 @max-[1200px]:px-2 flex flex-col justify-center gap-1.5 border-r border-[#b3ccd8]" title={help}>
    <span className="text-[13px] leading-none font-bold text-[#134e5e] whitespace-nowrap">{title}</span>
    <div className="flex items-center gap-1.5 h-9">{children}</div>
  </div>
);

/** What the row's settings are for. (Pale: a label. Teal is for what can be clicked, or is chosen.) */
const Name = ({ children, sub }: { children: ReactNode; sub: string }) => (
  <div className="h-[82px] shrink-0 w-32 px-4 @max-[1200px]:w-28 @max-[960px]:w-24 @max-[1200px]:px-3 flex flex-col justify-center bg-[#bdd6e2] border-r border-[#a3c2d0] text-[#0b3b49]" data-box-name>
    <span className="text-[15px] leading-tight font-bold">{children}</span>
    <span className="text-sm text-[#134e5e]">{sub}</span>
  </div>
);

function Num({ name, value, onChange, min = 0, max = 100 }: { name: string; value: number; onChange: (v: number) => void; min?: number; max?: number }) {
  return (
    <label className={`${quick} !px-2 cursor-text`} title={`${name}, in % of the slide. Dragging the box or its corners does the same`}>
      <span className="font-normal text-slate-700">{name}</span>
      <input type="number" step={0.5} min={min} max={max} value={Math.round(value * 10) / 10} aria-label={name} className="bare-number w-7 bg-transparent text-right font-bold outline-none tabular-nums"
        onChange={(e) => { const v = Number(e.target.value); if (Number.isFinite(v)) onChange(Math.min(max, Math.max(min, v))); }} />
    </label>
  );
}
const segs = 'flex rounded-md border border-[#8fb0be] overflow-hidden bg-white divide-x divide-[#b3ccd8]';
const seg = (on: boolean) => `h-[34px] px-2.5 @max-[960px]:px-1.5 text-sm ${on ? 'bg-cyan-700 text-white' : 'text-slate-800 hover:bg-slate-100'}`;
/** Left, centre or right, drawn as its lines of words */
const Lines = ({ to }: { to: 'left' | 'center' | 'right' }) => (
  <svg width="16" height="14" viewBox="0 0 16 14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
    {[14, 8, 12].map((w, i) => { const x = to === 'left' ? 1 : to === 'right' ? 15 - w : 8 - w / 2; return <line key={i} x1={x} x2={x + w} y1={2 + i * 5} y2={2 + i * 5} />; })}
  </svg>
);

type Update = (patch: Partial<SlideElement>) => void;

export default function BoxRow({ element, order, speaking, update, onSpeakAt, onCopy, onDelete, onLayer, placing, onPlacePointer, drawingLine, slide, cover, extra, slideNumber, slideCount, updateSlide, onPickBackground, newHere }: {
  element: SlideElement | null;
  /** When the box is spoken (1 = first), or null: silent, or it has no words yet */
  order: number | null;
  /** How many boxes on this slide are spoken */
  speaking: number;
  update: Update;
  /** Say it first, second… (null: by where it is on the slide) */
  onSpeakAt: (n: number | null) => void;
  onCopy: () => void;
  onDelete: () => void;
  onLayer: (dir: 1 | -1) => void;
  placing: number | null;
  onPlacePointer: (index: number | null, line?: boolean) => void;
  /** Marks can have a line drawn for them (not in a lesson with "Laser follows lines" off) */
  drawingLine?: { drawing: number | null };
  slide: Slide;
  /** The cover is being edited */
  cover: boolean;
  /** …or the slide's extra help */
  extra: boolean;
  slideNumber: number;
  slideCount: number;
  updateSlide: (patch: Partial<Slide>) => void;
  onPickBackground: () => void;
  /** Nobody has clicked a box in this browser yet: the hint that says to stands out */
  newHere: boolean;
}) {
  return (
    <div className="relative z-30 shrink-0 @container bg-[#d5e6ef] border-b border-[#a9c4d1]" role="toolbar" aria-label={element ? 'Settings of the selected box' : 'Settings of the slide'} data-box-row>
      <div className="flex flex-wrap min-h-[82px]" data-help={element ? 'box-settings' : undefined}>
        {element ? <BoxSettings {...{ element, order, speaking, update, onSpeakAt, onCopy, onDelete, onLayer, placing, onPlacePointer, drawingLine }} />
          : <SlideSettings {...{ slide, cover, extra, slideNumber, slideCount, updateSlide, onPickBackground, newHere }} />}
      </div>
    </div>
  );
}

function BoxSettings({ element: el, order, speaking, update, onSpeakAt, onCopy, onDelete, onLayer, placing, onPlacePointer, drawingLine }: {
  element: SlideElement; order: number | null; speaking: number; update: Update; onSpeakAt: (n: number | null) => void;
  onCopy: () => void; onDelete: () => void; onLayer: (dir: 1 | -1) => void; placing: number | null; onPlacePointer: (index: number | null, line?: boolean) => void; drawingLine?: { drawing: number | null };
}) {
  const kinds = el.type === 'chart' ? CHART_KINDS : el.type === 'diagram' ? DIAGRAM_KINDS : el.type === 'activity' ? ACTIVITY_KINDS : null;
  const { names, parts } = colorParts(el);
  const spots = el.pointers?.length ?? 0;
  const place = (
    <>
      <Num name="Left" value={el.x} max={100 - el.w} onChange={(x) => update({ x })} />
      <Num name="Top" value={el.y} max={100 - el.h} onChange={(y) => update({ y })} />
      <Num name="Wide" value={el.w} min={3} max={100 - el.x} onChange={(w) => update({ w })} />
      <Num name="Tall" value={el.h} min={3} max={100 - el.y} onChange={(h) => update({ h })} />
    </>
  );
  return (
    <>
      <Name sub="selected">{boxName(el)}</Name>

      {kinds && (
        <Group title="Kind">
          <select className={`${quick} w-44 @max-[1200px]:w-36`} value={('kind' in el ? el.kind : undefined) ?? 'bar'} aria-label="Kind" title={kinds.find(([k]) => k === ('kind' in el ? el.kind : 'bar'))?.[2]}
            onChange={(e) => update({ kind: el.type === 'chart' && e.target.value === 'bar' ? undefined : e.target.value } as Partial<SlideElement>)}>
            {/* (the one it is, by its name alone: the rest of the words were cut off in the closed list) */}
            {kinds.map(([k, name, about]) => <option key={k} value={k}>{k === (('kind' in el ? el.kind : undefined) ?? 'bar') ? name : `${name}: ${about}`}</option>)}
          </select>
        </Group>
      )}
      {el.type === 'text' && (
        <>
          <Group title="Style">
            <select className={`${quick} @max-[1200px]:w-24`} value={el.style} aria-label="Style" onChange={(e) => update({ style: e.target.value as TextStyle })}>
              <option value="title">Title</option>
              <option value="body">Body</option>
              <option value="caption">Caption</option>
              <option value="bigNumber">Big number</option>
            </select>
            <div className={segs} role="group" aria-label="Bold and alignment">
              <button aria-pressed={!!el.bold} aria-label="Bold" title="Bold" className={`${seg(!!el.bold)} font-extrabold`} onClick={() => update({ bold: !el.bold || undefined })}>B</button>
              {(['left', 'center', 'right'] as const).map((a) => (
                <button key={a} aria-pressed={(el.align ?? 'left') === a} aria-label={`Align ${a}`} title={`Align ${a}`} className={seg((el.align ?? 'left') === a)} onClick={() => update({ align: a })}><Lines to={a} /></button>
              ))}
            </div>
          </Group>
          <Group title="Colour"><input type="color" className="swatch" aria-label="Colour of the words" value={el.color ?? '#0f172a'} onChange={(e) => update({ color: e.target.value })} /></Group>
        </>
      )}
      {el.type === 'image' && (
        <Group title="Fit">
          <select className={quick} value={el.fit ?? 'contain'} aria-label="Fit" onChange={(e) => update({ fit: e.target.value as 'cover' | 'contain' })}>
            <option value="contain">Whole picture</option>
            <option value="cover">Fill the box</option>
          </select>
          <Menu className={quick} width="w-72" title="Zoom in on a part of the picture" label={<><Icon name="crop" size={15} /> {(el.zoom ?? 1).toFixed(1)}×</>}>
            {() => <Zoom el={el} update={update} />}
          </Menu>
        </Group>
      )}
      {names.length > 0 && (
        <Group title="Colours">
          {names.length <= 3 ? <ColorsField bare el={el as { colors?: string[] }} names={names} parts={parts} update={update} /> : (
            <Menu className={quick} width="w-80" title="A colour for each part" label={<>{names.slice(0, 3).map((n, i) => <Dot key={i} el={el} i={i} part={parts[i]} />)} {names.length} parts</>}>
              {() => <div className="p-2"><ColorsField el={el as { colors?: string[] }} names={names} parts={parts} update={update} /></div>}
            </Menu>
          )}
        </Group>
      )}

      <Group title="Professor says it" help="When the professor talks about this box: first, second… or not at all (silent)">
        <select className={`${quick} w-32 @max-[1200px]:w-28`} aria-label="Speaking order" value={el.silent ? 'silent' : typeof el.queue === 'number' && order ? String(order) : 'auto'}
          onChange={(e) => (e.target.value === 'silent' ? update({ silent: true }) : onSpeakAt(e.target.value === 'auto' ? null : Number(e.target.value)))}>
          <option value="auto">{order && typeof el.queue !== 'number' ? `${nth(order)} of ${speaking}` : 'By its place'}</option>
          {!el.silent && order && Array.from({ length: speaking }, (_, i) => i + 1).filter((n) => n !== order || typeof el.queue === 'number').map((n) => <option key={n} value={n}>{nth(n)} of {speaking}</option>)}
          <option value="silent">Silent</option>
        </select>
      </Group>
      {/* (a hands-on box has its own spots to place; a silent one is never pointed at) */}
      {el.type !== 'activity' && !el.silent && (
        <Group title={<>Laser pointer <AiBadge short show={el.pointersByAI} /></>}>
          <Menu className={quick} width="w-96" title="A red dot points at a spot when the professor says a phrase" label={<><Icon name="pointer" size={15} /> {spots > 0 && spots} <span className="@max-[1200px]:hidden">{spots ? `spot${spots === 1 ? '' : 's'}` : 'Add a spot'}</span></>}>
            {() => <div className="p-2"><LaserMarks el={el} update={update} placing={placing} onPlace={onPlacePointer} lines={drawingLine} /></div>}
          </Menu>
        </Group>
      )}
      <Group title="Size and position (%)">
        <div className="hidden @min-[1290px]:flex gap-1.5">{place}</div>
        <div className="@min-[1290px]:hidden">
          <Menu className={quick} width="w-60" title="Size and position" label={<><Icon name="ruler" size={15} /> {Math.round(el.w)} × {Math.round(el.h)}</>}>
            {() => <div className="p-2 grid grid-cols-2 gap-1.5">{place}</div>}
          </Menu>
        </div>
      </Group>
      <span className="flex-1" />
      {/* (the box itself: each icon with its word) */}
      <div className="h-[82px] shrink-0 px-3 @max-[1200px]:px-2 flex items-center gap-1 @max-[1200px]:gap-0.5" role="group" aria-label="This box" data-box-actions>
        <button className={quickUnder} onClick={onCopy} title="Copy this box (Ctrl+D)"><Icon name="copy" size={18} />Copy</button>
        <button className={`${quickUnder} @max-[960px]:hidden`} onClick={() => onLayer(1)} title="In front of the box over it" aria-label="Bring forward"><Icon name="layer-up" size={18} />Front</button>
        <button className={`${quickUnder} @max-[960px]:hidden`} onClick={() => onLayer(-1)} title="Behind the box under it" aria-label="Send backward"><Icon name="layer-down" size={18} />Behind</button>
        <button className={`${quickUnder} hover:!bg-red-50 hover:!text-red-700 hover:!border-red-400`} onClick={onDelete} title="Delete this box (Del)"><Icon name="trash" size={18} />Delete</button>
      </div>
    </>
  );
}

const Dot = ({ el, i, part }: { el: SlideElement; i: number; part?: string }) => <span className="w-4 h-4 rounded" style={{ background: colorAt(el as { colors?: string[] }, i, part) }} aria-hidden />;

/** Crop: zoom in on a part of the picture, and which part stays in view */
function Zoom({ el, update }: { el: Extract<SlideElement, { type: 'image' }>; update: Update }) {
  return (
    <div className="p-2 flex flex-col gap-2" data-crop>
      <span className="text-sm font-semibold text-slate-800">Zoom in on a part</span>
      <div className="flex items-center gap-2">
        <input type="range" min={1} max={4} step={0.05} value={el.zoom ?? 1} aria-label="Zoom" className="flex-1 accent-cyan-700"
          onChange={(e) => update({ zoom: Number(e.target.value) > 1.01 ? Number(e.target.value) : undefined } as Partial<SlideElement>)} />
        <span className="w-10 text-xs text-slate-700 tabular-nums text-right">{(el.zoom ?? 1).toFixed(1)}×</span>
      </div>
      {((el.zoom ?? 1) > 1 || el.fit === 'cover') && (['x', 'y'] as const).map((k) => (
        <label key={k} className="text-xs text-slate-700">{k === 'x' ? 'Left ↔ right' : 'Top ↕ bottom'}
          <input type="range" min={0} max={100} step={1} value={el.focus?.[k] ?? 50} aria-label={k === 'x' ? 'Which part, left to right' : 'Which part, top to bottom'} className="w-full accent-cyan-700"
            onChange={(e) => update({ focus: { x: el.focus?.x ?? 50, y: el.focus?.y ?? 50, [k]: Number(e.target.value) } } as Partial<SlideElement>)} />
        </label>
      ))}
      {(el.zoom || el.focus) && <button className="self-start text-xs underline text-slate-700" onClick={() => update({ zoom: undefined, focus: undefined } as Partial<SlideElement>)}>Show the whole picture again</button>}
      <p className="text-xs text-slate-500">Laser-pointer spots move with the picture.</p>
    </div>
  );
}

function SlideSettings({ slide, cover, extra, slideNumber, slideCount, updateSlide, onPickBackground, newHere }: {
  slide: Slide; cover: boolean; extra: boolean; slideNumber: number; slideCount: number; updateSlide: (patch: Partial<Slide>) => void; onPickBackground: () => void; newHere: boolean;
}) {
  const fallback = cover ? '#0f172a' : '#ffffff';
  const color = /^#[0-9a-f]{6}$/i.test(slide.background?.color ?? '') ? slide.background!.color! : fallback;
  return (
    <>
      <Name sub={cover ? 'seen first' : extra ? `for slide ${slideNumber}` : `of ${slideCount}`}>{cover ? 'Cover' : extra ? 'Extra help' : `Slide ${slideNumber}`}</Name>
      {!cover && (
        <Group title={<>Topic <AiBadge short show={slide.topicByAI} /></>} help="Only you see this. Slides in a row with the same topic are one topic (“next topic”, “go to”).">
          <input id="slide-topic" className={`${quick} w-64 @max-[960px]:w-40 !justify-start`} value={slide.topic ?? ''} aria-label="Topic" placeholder="Blank: the AI names it"
            onChange={(e) => updateSlide({ topic: e.target.value || undefined, topicByAI: undefined })} />
        </Group>
      )}
      <Group title="Background">
        <input type="color" aria-label="Background colour" className="swatch" value={color} onChange={(e) => updateSlide({ background: { ...slide.background, color: e.target.value } })} />
        <button className={quick} onClick={onPickBackground}><Icon name="image" size={15} /> {slide.background?.image ? 'Change the picture' : 'Use a picture'}</button>
        {slide.background?.image && <button className={quick} onClick={() => updateSlide({ background: { ...slide.background, image: undefined } })}>Remove it</button>}
      </Group>
      {newHere
        ? <span className="self-center ml-4 px-4 @max-[960px]:ml-2 @max-[960px]:px-3 h-11 rounded-lg bg-slate-900 text-white text-[15px] @max-[960px]:text-sm font-semibold whitespace-nowrap flex items-center gap-2.5 shadow-md" data-start-here><Icon name="hands-on-activity" size={20} /> <span>Click anything <span className="@max-[960px]:hidden">on the slide </span>to change it</span></span>
        : <span className="self-center px-4 text-sm text-[#134e5e]">{extra ? 'What a learner who’s lost sees instead. Click anything on it to change it.' : 'Click anything on the slide to change it.'}</span>}
    </>
  );
}
