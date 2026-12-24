'use client';

import type { SlideElement } from '@/lib/canvas/types';
import type { Warning } from '@/lib/canvas/checks';
import { AiBadge } from './AiBadge';
import { ActivityFields, DescribeButton, DiagramFields } from './BoxFields';
import Card from './Card';
import GrowText from './GrowText';
import HearIt from './HearIt';
import { input, label, small } from './ui';

// The side panel with a box selected: its words, in two cards. What it shows, and what the professor says about it. Its
// quick settings (kind, colours, order, size) are in the row above the slide: BoxRow.tsx. With nothing selected:
// SlideInspector.tsx. (Was: four parts, one at a time, each opened from the row above the slide.)
export function ElementInspector({ el, order, update, warnings, placing, onPlacePointer, about, onPickPicture }: {
  el: SlideElement;
  /** A hands-on box's picture (explore, slider): opens the pictures to choose one */
  onPickPicture?: () => void;
  /** The lesson and the slide's topic (context for "Describe it") */
  about?: { lessonTitle?: string; topic?: string };
  /** The laser mark or explore spot being placed (click on the slide to put it), if any */
  placing?: number | null;
  onPlacePointer?: (index: number | null) => void;
  /** 1-based speaking position, or null when silent */
  order: number | null;
  update: (patch: Partial<SlideElement>) => void;
  warnings: Warning[];
}) {
  return (
    <div className="flex flex-col gap-3" data-inspector="element">
      {/* (the answer check's ⚠ is in the hands-on box's own card below) */}
      {warnings.filter((w) => w.kind !== 'answers').map((w, i) => (
        <p key={i} className="text-xs text-amber-900 bg-amber-50 border border-amber-300 rounded-md px-2.5 py-2">⚠ {w.message}</p>
      ))}

      <Card tone="shows" icon="pencil" title="What it shows" data-card="shows">
        {el.type === 'text' ? (
          <GrowText id="inspector-text" aria-label="The words on the slide" fill={false} minRows={3} value={el.text} onChange={(e) => update({ text: e.target.value })} />
        ) : el.type === 'chart' ? (
          <>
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
            <div>
              <label className={label}>Unit</label>
              <input className={input} value={el.unit ?? ''} placeholder="lbs, %, years" onChange={(e) => update({ unit: e.target.value || undefined })} />
            </div>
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
              <p className="text-xs text-slate-500 mt-0.5">Shown small on the picture and listed on the sources page. Filled in for free pictures (Pictures → Find free).</p>
            </div>
          </>
        )}
      </Card>

      <Card tone="says" icon="speaker" title={<>What the professor says <AiBadge show={!el.silent && el.sayByAI} /></>} data-card="says">
        {el.silent ? (
          <>
            <p className="text-sm text-slate-700">Nothing: this box is silent{el.type === 'image' ? ', a decoration' : ', like a title or a label'}.</p>
            <button className={`${small} self-start`} onClick={() => update({ silent: undefined })}>Have the professor talk about it</button>
          </>
        ) : (
          <>
            <div className="flex flex-col gap-2">
              {!order && (
                <p className="text-xs text-slate-600">
                  {el.type === 'image' && !el.alt?.trim()
                      ? 'Won’t speak yet: give it a description (the AI writes its words from that when you save), or type the words here.'
                      : 'Will speak once its words are written: the AI writes them when you save.'}
                </p>
              )}
              <GrowText id="inspector-say" aria-label="Spoken words" fill={false} minRows={4} value={el.say ?? ''}
                placeholder={el.type === 'text' ? 'Leave blank: the AI writes this from the knowledge base when you save.' : 'Leave blank: the AI writes this from the description when you save.'}
                onChange={(e) => update({ say: e.target.value || undefined, sayByAI: undefined })} />
              {!!order && <HearIt key={el.id} el={el} />}
            </div>
            <details className="group border-t border-slate-200 pt-3" data-plain>
              <summary className="cursor-pointer text-sm font-semibold text-slate-800">Simpler version <AiBadge show={el.plainByAI} /></summary>
              <div className="mt-2 flex flex-col gap-2">
                <p className="text-xs text-slate-600">Said when a learner asks for simpler words.</p>
                <GrowText id="inspector-plain" aria-label="Simpler version" fill={false} minRows={3} value={el.plain ?? ''} placeholder="Leave blank: the AI writes it when you save."
                  onChange={(e) => update({ plain: e.target.value || undefined, plainByAI: undefined })} />
                {!!el.plain?.trim() && <HearIt key={`${el.id}:plain`} el={el} mode="plain" />}
              </div>
            </details>
          </>
        )}
      </Card>
    </div>
  );
}
