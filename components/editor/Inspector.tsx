'use client';

import Icon from '@/components/Icon';
import { useEffect, useRef, useState } from 'react';
import type { ActivityElement, ChartElement, DeckBank, DeckQuiz, DiagramElement, Slide, SlideElement, TextStyle } from '@/lib/canvas/types';
import SlideCanvas from '@/components/canvas/SlideCanvas';
import { CLASSMATES } from '@/lib/classmates';
import type { Warning } from '@/lib/canvas/checks';
import { answerBasis, BANK_PER_TOPIC, QUIZ_ASKED, QUIZ_POOL } from '@/lib/canvas/aiFields';
import { activityReady } from '@/lib/canvas/queue';
import { parseFraction } from '@/lib/mathText';
import Section from './Section';
import { colorAt } from '@/components/canvas/palette';
import { SHAPES, angleName, isAngle } from './templates';

// Right-hand panel: everything about the selected element, or the slide when
// nothing is selected.

const label = 'block text-xs font-bold text-slate-700 mb-1';
const input = 'w-full px-2 py-1.5 rounded-md border border-slate-400 bg-white text-sm text-slate-900 outline-none focus:border-slate-400 focus:ring-1 focus:ring-cyan-600';
const small = 'px-2 py-1 rounded-md border border-slate-400 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-800';

function AiBadge({ show }: { show?: boolean }) {
  return show ? <span className="ml-2 px-1.5 py-0.5 rounded bg-violet-100 text-violet-700 text-xs font-semibold normal-case tracking-normal">AI-written</span> : null;
}

function Num({ value, onChange, min = 0, max = 100 }: { value: number; onChange: (v: number) => void; min?: number; max?: number }) {
  return (
    <input
      type="number"
      step={0.5}
      min={min}
      max={max}
      value={Math.round(value * 100) / 100}
      onChange={(e) => { const v = Number(e.target.value); if (Number.isFinite(v)) onChange(Math.min(max, Math.max(min, v))); }}
      className={input}
    />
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
}: {
  el: SlideElement;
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
    <div className="flex flex-col gap-1" data-inspector="element">
      {/* (stays at the top while the parts below scroll: what's selected, and Duplicate / Delete) */}
      <div className="sticky -top-3 z-10 -mx-3 -mt-3 px-3 py-2 bg-white border-b border-slate-200 flex items-center justify-between">
        <h3 className="font-bold text-slate-900 text-base">{el.type === 'text' ? 'Text box' : el.type === 'chart' ? 'Chart' : el.type === 'diagram' ? 'Diagram' : el.type === 'activity' ? 'Hands-on box' : 'Picture'}</h3>
      </div>

      {/* (the answer check's ⚠ is in the hands-on box's own panel below) */}
      {warnings.filter((w) => w.kind !== 'answers').map((w, i) => (
        <p key={i} className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2 py-1.5">⚠ {w.message}</p>
      ))}

      <Section id={`el-shows-${el.type}`} icon="pencil" title="What it shows" hint={el.type === 'text' ? 'The words, their style and color' : el.type === 'image' ? 'Description, caption, credit, fit' : 'What’s in it'} open>
      {el.type === 'text' ? (
        <>
          <div>
            <label className={label} htmlFor="inspector-text">Shown text</label>
            <textarea id="inspector-text" rows={4} className={input} value={el.text} onChange={(e) => update({ text: e.target.value })} />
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
              <input type="color" className="w-full h-[34px] rounded-md border border-slate-300" value={el.color ?? '#0f172a'} onChange={(e) => update({ color: e.target.value })} />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button className={`${small} ${el.bold ? '!bg-slate-900 !text-white hover:!bg-slate-700' : ''}`} onClick={() => update({ bold: !el.bold || undefined })}><b>B</b></button>
            {(['left', 'center', 'right'] as const).map((a) => (
              <button key={a} className={`${small} ${(el.align ?? 'left') === a ? '!bg-slate-900 !text-white hover:!bg-slate-700' : ''}`} onClick={() => update({ align: a })}>
                {a === 'left' ? '⯇ Left' : a === 'center' ? 'Center' : 'Right ⯈'}
              </button>
            ))}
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
            <textarea rows={2} className={input} value={el.alt ?? ''} placeholder="What the chart shows" onChange={(e) => update({ alt: e.target.value || undefined })} />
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
            <textarea rows={3} className={`${input} ${!el.alt?.trim() && !el.silent ? 'border-amber-400 bg-amber-50' : ''}`} value={el.alt ?? ''} placeholder="What the image shows" onChange={(e) => update({ alt: e.target.value })} />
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
      )}
      </Section>

      <Section id="el-says" icon="speaker" title="What the professor says" hint={el.silent ? 'Silent: it doesn’t speak' : order ? `Speaks #${order} on this slide` : 'Spoken words and the simpler version'} open>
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
            <div>
              <label className={label}>Spoken words <AiBadge show={el.sayByAI} /></label>
              <textarea
                rows={5}
                className={input}
                value={el.say ?? ''}
                placeholder={el.type === 'text'
                  ? 'Leave blank: the AI writes this from the knowledge base when you save.'
                  : 'Leave blank: the AI writes this from the description when you save.'}
                onChange={(e) => update({ say: e.target.value || undefined, sayByAI: undefined })}
              />
            </div>
            <div>
              <label className={label}>Plain version (“simpler please”) <AiBadge show={el.plainByAI} /></label>
              <textarea
                rows={3}
                className={input}
                value={el.plain ?? ''}
                placeholder="Leave blank: the AI writes it when you save."
                onChange={(e) => update({ plain: e.target.value || undefined, plainByAI: undefined })}
              />
            </div>
          </>
        )}
      </Section>

      {!el.silent && (
        <Section id="el-order" icon="pointer" title="Speaking order and laser pointer" hint={`${el.queue ? `Queue ${el.queue}` : 'Reading order'}${el.type !== 'activity' ? ` · ${el.pointers?.length ?? 0} laser mark${el.pointers?.length === 1 ? '' : 's'}` : ''}`}>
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
        </Section>
      )}

      <Section id="el-place" icon="ruler" title="Size and position" hint={`At ${Math.round(el.x)}, ${Math.round(el.y)} · ${Math.round(el.w)} wide, ${Math.round(el.h)} tall`}>
      <div>
        <label className={label}>Position and size (% of the slide)</label>
        <div className="grid grid-cols-4 gap-1 text-xs text-slate-500">
          <span>X</span><span>Y</span><span>Width</span><span>Height</span>
          <Num value={el.x} max={100 - el.w} onChange={(x) => update({ x })} />
          <Num value={el.y} max={100 - el.h} onChange={(y) => update({ y })} />
          <Num value={el.w} min={3} max={100 - el.x} onChange={(w) => update({ w })} />
          <Num value={el.h} min={3} max={100 - el.y} onChange={(h) => update({ h })} />
        </div>
      </div>
      </Section>
    </div>
  );
}

export function SlideInspector({
  slide,
  update,
  warnings,
  onPickBackground,
  recap,
  recapByAI,
  onRecap,
  topicStart,
  quiz,
  quizStale,
  onQuiz,
  bank,
  bankPending,
  slides,
  onBank,
  onGrowMedia,
}: {
  slide: Slide;
  /** The first slide of its topic: it has the topic's introduction */
  topicStart?: boolean;
  update: (patch: Partial<Slide>) => void;
  warnings: Warning[];
  onPickBackground: () => void;
  /** The whole lesson's end-of-lesson recap */
  recap?: string;
  recapByAI?: boolean;
  onRecap: (text: string) => void;
  /** The end-of-lesson quiz pool; stale: the lesson changed since it was checked */
  quiz?: DeckQuiz;
  quizStale?: boolean;
  /** The question bank, the topics it still has to write (on save), and a change to it */
  bank?: DeckBank;
  bankPending?: string[];
  /** The lesson's slides (for a class question's slide) */
  slides?: Slide[];
  onBank?: (change: (bank: DeckBank | undefined) => DeckBank | undefined) => void;
  /** Grow the slide's pictures into its empty space (on the layer being edited) */
  onGrowMedia?: () => void;
  /** Change the quiz (undefined: write a new pool on the next save) */
  onQuiz: (change: (quiz: DeckQuiz | undefined) => DeckQuiz | undefined) => void;
}) {
  return (
    <div className="flex flex-col gap-1" data-inspector="slide">
      <div className="sticky -top-3 z-10 -mx-3 -mt-3 px-3 py-2 bg-white border-b border-slate-200">
        <h3 className="font-bold text-slate-900 text-base">This slide</h3>
        <p className="text-xs text-slate-600">Click a box on the slide to edit it. Drag to move it, pull its corners to resize.</p>
      </div>
      {warnings.length > 0 && (
        <div className="flex flex-col gap-1.5" data-slide-checks>
          {warnings.map((w, i) => (
            <p key={i} className={`text-xs rounded-md px-2 py-1.5 border ${w.level === 'warn' ? 'text-amber-900 bg-amber-50 border-amber-300' : 'text-slate-700 bg-slate-50 border-slate-200'}`}>
              {w.level === 'warn' ? '⚠' : 'ℹ'} {w.message}
              {w.kind === 'space' && (
                onGrowMedia && <button className="ml-1.5 underline text-slate-900 hover:text-slate-950" onClick={onGrowMedia}>⤢ Make them bigger</button>
              )}
              {w.kind === 'topic' && w.topic && (
                <button className="ml-1.5 underline text-slate-900 hover:text-slate-950" onClick={() => update({ topic: w.topic, topicByAI: undefined })}>Use “{w.topic}”</button>
              )}
            </p>
          ))}
        </div>
      )}
      <Section id="slide-basics" icon="folder" title="Topic and background" hint={slide.topic?.trim() || 'No topic yet'} open>
      <div>
        <label className={label}>Topic <AiBadge show={slide.topicByAI} /></label>
        <input
          className={input}
          value={slide.topic ?? ''}
          placeholder="Blank: the AI names it when you save"
          onChange={(e) => update({ topic: e.target.value || undefined, topicByAI: undefined })}
        />
        <p className="text-xs text-slate-500 mt-1">Only you see this. Slides in a row with the same topic are one topic (“next topic”, “go to”).</p>
      </div>
      {topicStart && (
        <div>
          <label className={label}>Topic introduction <AiBadge show={slide.intro?.sayByAI && !slide.intro?.off} /></label>
          <textarea
            rows={3}
            className={input}
            value={slide.intro?.say ?? ''}
            disabled={slide.intro?.off}
            placeholder={slide.intro?.off ? 'No introduction' : 'Blank: the AI writes one when you save'}
            onChange={(e) => update({ intro: { ...slide.intro, say: e.target.value || undefined, sayByAI: undefined } })}
          />
          <label className="flex items-center gap-2 text-xs text-slate-600 mt-1">
            <input type="checkbox" checked={!!slide.intro?.off} onChange={(e) => update({ intro: { ...slide.intro, off: e.target.checked || undefined } })} />
            No introduction for this topic
          </label>
          <p className="text-xs text-slate-500 mt-1">Said before this slide, with the topic&apos;s name on a small title card.</p>
        </div>
      )}
      <div>
        <label className={label}>Background</label>
        <div className="flex items-center gap-2">
          <input
            type="color"
            className="w-12 h-[34px] rounded-md border border-slate-300"
            value={slide.background?.color ?? '#ffffff'}
            onChange={(e) => update({ background: { ...slide.background, color: e.target.value } })}
          />
          <button className={small} onClick={onPickBackground}>{slide.background?.image ? 'Change image' : 'Use an image'}</button>
          {slide.background?.image && (
            <button className={small} onClick={() => update({ background: { ...slide.background, image: undefined } })}>Remove image</button>
          )}
        </div>
      </div>
      </Section>

      {/* Lesson-wide, so they sit apart from the slide's own settings (each folds: they're long) */}
      {onBank && (
        <Section id="slide-bank" icon="raised-hand" title="Class questions" hint={`What the classmates ask in “${slide.topic?.trim() || 'this topic'}”`}>
          <BankSection bank={bank} topic={slide.topic?.trim() ?? ''} pending={bankPending ?? []} onBank={onBank} slides={slides} />
        </Section>
      )}
      <Section id="lesson-end" icon="flag" title="The end of the lesson" hint="The recap the professor says, and the quiz">
      <div>
        <label className={label}>End-of-lesson recap <AiBadge show={recapByAI} /></label>
        <textarea
          rows={5}
          className={input}
          value={recap ?? ''}
          placeholder="Blank: the AI writes it when you publish. What the professor says after the last slide."
          onChange={(e) => onRecap(e.target.value)}
        />
        <p className="text-xs text-slate-500 mt-1">
          {recapByAI ? 'Written by the AI: it is rewritten on each publish until you edit it.' : recap?.trim() ? 'Yours: publishing keeps it as it is.' : ''}
        </p>
        <QuizSection quiz={quiz} stale={quizStale} onQuiz={onQuiz} />
      </div>
      </Section>
    </div>
  );
}

/**
 * The question bank for the topic of the slide being edited: the questions the classmates ask (and a
 * learner's close question gets), each with its answer slide. Edit a question's words, take one out,
 * or have the topic's written again. On or off for the lesson.
 */
function BankSection({ bank, topic, pending, onBank, slides = [] }: {
  bank?: DeckBank; topic: string; pending: string[];
  /** The lesson's slides: a question's slide (its anchor) is picked from its topic's */
  slides?: Slide[];
  onBank: (change: (bank: DeckBank | undefined) => DeckBank | undefined) => void;
}) {
  const off = !!bank?.off;
  const mine = (bank?.questions ?? []).filter((q) => q.topic === topic);
  const total = bank?.questions.length ?? 0;
  const topicSlides = slides.map((s, n) => ({ s, n })).filter(({ s }) => s.topic?.trim() === topic);
  const edit = (id: string, change: (q: DeckBank['questions'][number]) => DeckBank['questions'][number] | null) =>
    onBank((b) => b && { ...b, questions: b.questions.flatMap((q) => (q.id === id ? (change(q) ? [change(q)!] : []) : [q])) });
  return (
    <div data-bank-section>
      <label className="flex items-center gap-2 text-sm text-slate-700">
        <input type="checkbox" checked={!off}
          onChange={(e) => onBank((b) => ({ questions: b?.questions ?? [], from: b?.from ?? {}, off: !e.target.checked || undefined }))} />
        About {BANK_PER_TOPIC} questions per topic, each with its answer slide
      </label>
      {!off && (
        <>
          <p className="text-xs text-slate-500 mt-1">
            The classmates ask these, and a learner who asks something close gets the answer slide at once. Written by the AI when you save
            ({total} in the lesson{pending.length ? `; ${pending.length} topic${pending.length === 1 ? '' : 's'} still to write` : ''}).
          </p>
          {!topic ? <p className="text-xs text-slate-500 mt-1">This slide has no topic yet.</p> : (
            <details className="mt-1.5 rounded-md border border-slate-200" open={mine.length > 0 && mine.length <= 3}>
              <summary className="cursor-pointer px-2 py-1.5 text-xs font-semibold text-slate-700">
                “{topic}”: {mine.length ? `${mine.length} question${mine.length === 1 ? '' : 's'}` : pending.includes(topic) ? 'written when you save' : 'none'}
              </summary>
              <ol className="flex flex-col divide-y divide-slate-100">
                {mine.map((q) => {
                  const c = CLASSMATES[q.asker];
                  return (
                    <li key={q.id} className="px-2 py-2 text-xs text-slate-700 flex flex-col gap-1.5" data-bank-question>
                      <div className="flex items-center gap-1.5">
                        <span className="shrink-0 w-5 h-5 rounded-full text-white text-xs font-bold flex items-center justify-center" style={{ background: c.color }} title={`${c.name} asks it`}>{c.name[0]}</span>
                        <input className="flex-1 min-w-0 px-1.5 py-1 rounded border border-slate-200 text-xs" value={q.q} maxLength={200} aria-label="The question"
                          onChange={(e) => edit(q.id, (x) => ({ ...x, q: e.target.value, byAI: undefined }))} />
                        <button className="shrink-0 text-slate-400 hover:text-red-600" title="Take this question out" aria-label="Take this question out"
                          onClick={() => edit(q.id, () => null)}>✕</button>
                      </div>
                      {topicSlides.length > 0 && (
                        <label className="flex items-center gap-1.5 text-slate-500" title="The classmate asks it while this slide is up (or later in the topic)">
                          Asked on
                          <select className="px-1 py-0.5 rounded border border-slate-200 text-xs" value={q.anchor ?? ''} aria-label="The slide it's asked on"
                            onChange={(e) => edit(q.id, (x) => ({ ...x, anchor: e.target.value || undefined }))}>
                            <option value="">its closest slide (by its words)</option>
                            {topicSlides.map(({ s, n }) => <option key={s.id} value={s.id}>slide {n + 1}</option>)}
                          </select>
                        </label>
                      )}
                      <details>
                        <summary className="cursor-pointer text-slate-500">Answer slide {q.byAI ? '(AI)' : ''}</summary>
                        <div className="mt-1 rounded border border-slate-200 overflow-hidden pointer-events-none"><SlideCanvas slide={q.slide} width="100%" /></div>
                        <p className="mt-1 text-slate-500">{q.slide.elements.map((e) => e.say?.trim()).filter(Boolean).join(' ')}</p>
                      </details>
                    </li>
                  );
                })}
              </ol>
              {mine.some((q) => q.byAI) && (
                <button className={`${small} m-2`}
                  onClick={() => { if (window.confirm(`Write “${topic}”'s questions again? The AI's are replaced when you save; ones you edited stay.`)) onBank((b) => b && { ...b, from: Object.fromEntries(Object.entries(b.from).filter(([t]) => t !== topic)) }); }}>
                  Write them again
                </button>
              )}
            </details>
          )}
        </>
      )}
    </div>
  );
}

/** The end-of-lesson quiz: on or off, and the pool the AI wrote (a question can be taken out). */
function QuizSection({ quiz, stale, onQuiz }: { quiz?: DeckQuiz; stale?: boolean; onQuiz: (change: (q: DeckQuiz | undefined) => DeckQuiz | undefined) => void }) {
  const qs = quiz?.questions ?? [];
  const off = !!quiz?.off;
  return (
    <div className="mt-4" data-quiz-section>
      <label className={label}>End-of-lesson quiz</label>
      <label className="flex items-center gap-2 text-sm text-slate-700">
        <input type="checkbox" checked={!off}
          onChange={(e) => onQuiz((q) => ({ questions: q?.questions ?? [], from: q?.from ?? 'none', off: !e.target.checked || undefined }))} />
        {QUIZ_ASKED} questions at the end, picked at random (learners can skip it)
      </label>
      {!off && (
        <>
          <p className="text-xs text-slate-500 mt-1">
            {!quiz ? `Written by the AI when you save: ${QUIZ_POOL} questions, each answer checked against the lesson and the knowledge base.`
              : stale ? 'The lesson changed: the questions are checked against it again when you save (wrong ones are replaced).'
                : `Checked against the lesson and the knowledge base. Take out any you don't like.`}
          </p>
          {quiz && qs.length < QUIZ_ASKED && (
            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2 py-1.5 mt-1.5">
              ⚠ Fewer than {QUIZ_ASKED} questions: learners get no quiz. Write new ones below.
            </p>
          )}
          {qs.length > 0 && (
            <details className="mt-1.5 rounded-md border border-slate-200">
              <summary className="cursor-pointer px-2 py-1.5 text-xs font-semibold text-slate-700">{qs.length} question{qs.length === 1 ? '' : 's'} in the pool</summary>
              <ol className="flex flex-col divide-y divide-slate-100">
                {qs.map((q, i) => (
                  <li key={i} className="px-2 py-2 text-xs text-slate-700 flex gap-2" data-quiz-question>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-slate-900">{i + 1}. {q.q}</p>
                      <ul className="mt-0.5">
                        {q.choices.map((c, k) => (
                          <li key={k} className={k === q.answer ? 'text-emerald-700 font-semibold' : ''}>{k === q.answer ? '✓' : '·'} {c}</li>
                        ))}
                      </ul>
                      {q.why && <p className="mt-0.5 text-slate-500">{q.why}</p>}
                    </div>
                    <button className="shrink-0 self-start text-slate-400 hover:text-red-600" title="Take this question out" aria-label={`Take out question ${i + 1}`}
                      onClick={() => onQuiz((cur) => cur && { ...cur, questions: cur.questions.filter((_, j) => j !== i) })}>✕</button>
                  </li>
                ))}
              </ol>
            </details>
          )}
          {quiz && (
            <button className={`${small} mt-1.5`}
              onClick={() => { if (window.confirm('Replace all the questions with new ones? They are written when you save.')) onQuiz(() => undefined); }}>
              Write new questions
            </button>
          )}
        </>
      )}
    </div>
  );
}

/**
 * Laser-pointer marks: when the professor says the phrase, a red dot points
 * at the spot. "Place" then a click on the slide puts the mark there.
 */
/** "Describe it": the AI looks at the picture and writes its description (an undoable edit, then yours). */
function DescribeButton({ src, hasText, big, about, onDescribed }: {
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
      <button className={big ? 'w-full mt-1.5 px-3 py-2 rounded-md bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold disabled:opacity-60' : 'text-xs text-violet-700 hover:underline disabled:opacity-50'}
        onClick={run} disabled={busy} data-describe-it
        title="The AI looks at the picture and writes what it shows (Ctrl+Z undoes it)">
        {busy ? 'Looking at the picture…' : hasText ? 'Rewrite with AI' : big ? 'Describe it with AI' : 'Describe it'}
      </button>
      {error && <p className="basis-full text-xs text-red-700 mt-1" role="alert">{error}</p>}
    </>
  );
}

function LaserMarks({ el, update, placing, onPlace }: {
  el: SlideElement;
  update: (patch: Partial<SlideElement>) => void;
  placing: number | null;
  onPlace?: (index: number | null) => void;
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
      <textarea ref={box} id={id} rows={rows} className={`${input} font-mono text-xs`} value={text} placeholder={hint}
        onChange={(e) => {
          setText(e.target.value);
          onLines(e.target.value.split('\n').map((l) => l.split(/\s*(?:\||→|->)\s*/).map((c) => c.trim())).filter((c) => c[0]));
        }} />
      <p className="text-xs text-slate-500 mt-1">{hint}</p>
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

function DiagramFields({ el, update }: { el: DiagramElement; update: Update }) {
  const set = (patch: Partial<DiagramElement>) => update(patch as Partial<SlideElement>);
  return (
    <>
      <div>
        <label className={label}>Kind</label>
        <select className={input} value={el.kind} onChange={(e) => set({ kind: e.target.value as DiagramElement['kind'] })}>
          <option value="steps">Steps (boxes joined by arrows)</option>
          <option value="cycle">Cycle (round a circle)</option>
          <option value="timeline">Timeline (label = when)</option>
          <option value="compare">Compare (two columns)</option>
          <option value="sizes">Sizes (circles by value)</option>
          <option value="numberline">Number line (points on a line)</option>
          <option value="fraction">Fraction bars (3/4 = 3 of 4 shaded)</option>
          <option value="graph">Graph (points on x and y)</option>
          <option value="worked">Worked example (one line at a time)</option>
          <option value="area">Area model or array (rows by columns)</option>
          <option value="clock">Clock faces (3:45)</option>
          <option value="money">Coins and notes</option>
          <option value="shape">Shapes and angles</option>
          <option value="table">Table (rows and columns)</option>
        </select>
      </div>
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
      {el.kind === 'compare' && (
        <div className="grid grid-cols-2 gap-2">
          {[0, 1].map((i) => (
            <input key={i} className={input} placeholder={i ? 'Right header' : 'Left header'} value={el.columns?.[i] ?? ''}
              onChange={(e) => { const c: [string, string] = [el.columns?.[0] ?? '', el.columns?.[1] ?? '']; c[i] = e.target.value; set({ columns: c[0] || c[1] ? c : undefined }); }} />
          ))}
        </div>
      )}
      {el.kind === 'shape' ? <ShapeRows el={el} set={set} /> : <LinesField id="diagram-items" title="Items (one per line, up to 8)"
        hint={el.kind === 'compare' ? 'Left | Right' : el.kind === 'sizes' ? 'Label | value | note' : el.kind === 'timeline' ? 'When | What happened'
          : el.kind === 'numberline' ? 'What’s written (3/4) | where (0.75) | note' : el.kind === 'fraction' ? 'Fraction (3/4) | note'
          : el.kind === 'graph' ? 'x | y | name (optional) | line (when there are two)' : el.kind === 'worked' ? 'The line of working | why'
          : el.kind === 'area' ? 'What’s written under it (3 × 4 = 12)' : el.kind === 'clock' ? 'Time (3:45) | how it’s said' : el.kind === 'money' ? 'What’s on it (25¢, $5) | how many | note'
          : el.kind === 'table' ? 'One row per line, cells split by | (the first row is the header)' : 'Label | detail'}
        initial={el.items.map((i) => (el.kind === 'sizes' || el.kind === 'numberline' ? join(i.label, i.value, i.detail)
          : el.kind === 'money' ? join(i.label, i.value ?? 1, i.detail) : el.kind === 'table' ? i.label
          : el.kind === 'graph' ? join(i.x, i.value, i.label === `(${i.x}, ${i.value})` ? (i.line ? '' : undefined) : i.label, i.line) : join(i.label, i.detail))).join('\n')}
        onLines={(lines) => set({
          items: lines.slice(0, el.kind === 'graph' ? 12 : 8).map((c) => (el.kind === 'sizes'
            ? { label: c[0], value: numOr(c[1]) ?? 1, detail: c[2] || undefined }
            : el.kind === 'numberline' ? { label: c[0], value: numOr(c[1]) ?? fractionValue(c[0]) ?? 0, detail: c[2] || undefined }
            : el.kind === 'money' ? { label: c[0], value: numOr(c[1]) ?? 1, detail: c[2] || undefined }
            : el.kind === 'table' ? { label: c.join(' | ') }
            : el.kind === 'graph' ? { x: numOr(c[0]) ?? 0, value: numOr(c[1]) ?? 0, label: c[2] || `(${numOr(c[0]) ?? 0}, ${numOr(c[1]) ?? 0})`, ...(c[3] ? { line: c[3] } : {}) }
            : { label: c[0], detail: c[1] || undefined })),
        })} />}
      {el.kind === 'sizes' && (
        <div>
          <label className={label}>Unit</label>
          <input className={input} value={el.unit ?? ''} placeholder="lbs, feet" onChange={(e) => set({ unit: e.target.value || undefined })} />
        </div>
      )}
      <ColorsField el={el} update={update} names={
        el.kind === 'compare' ? [el.columns?.[0] || 'Left column', el.columns?.[1] || 'Right column']
          : el.kind === 'table' ? ['The header'] : el.kind === 'area' || el.kind === 'worked' ? ['The colour']
          : el.kind === 'money' ? []
          : el.kind === 'graph' ? [...new Set(el.items.map((i) => i.line ?? ''))].map((l, k) => l || `Line ${k + 1}`)
          : el.items.map((i) => i.label.split('|')[0].trim() || 'Item')} parts={el.items.map((i) => i.color)} />
      <div>
        <label className={label}>Description</label>
        <textarea rows={2} className={input} value={el.alt ?? ''} placeholder="Blank: made from the items" onChange={(e) => set({ alt: e.target.value || undefined })} />
      </div>
    </>
  );
}

/**
 * A box's own colours (charts, diagrams, hands-on): one swatch per part (a column, a group, a bar…), in order.
 * A part not given one keeps the usual colour. (Was: always blue, then orange, then green…)
 */
function ColorsField({ el, names, parts = [], update }: { el: { colors?: string[] }; names: string[]; parts?: (string | undefined)[]; update: Update }) {
  const list = names.slice(0, 8);
  if (!list.length) return null;
  const setAt = (i: number, c: string) => {
    const next = Array.from({ length: Math.max(el.colors?.length ?? 0, i + 1) }, (_, k) => el.colors?.[k] ?? '');
    next[i] = c;
    while (next.length && !next[next.length - 1]) next.pop();
    update({ colors: next.length ? next : undefined } as Partial<SlideElement>);
  };
  return (
    <div data-colors>
      <div className="flex items-center justify-between">
        <label className={label}>Colours</label>
        {!!el.colors?.length && <button className="text-xs text-slate-500 hover:text-slate-800 underline" onClick={() => update({ colors: undefined } as Partial<SlideElement>)}>Usual colours</button>}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {list.map((n, i) => (
          <label key={i} className="flex items-center gap-1 rounded-md border border-slate-300 bg-white pl-1 pr-2 py-0.5 text-xs text-slate-700 max-w-full" title={`Colour for ${n}`}>
            <input type="color" value={/^#[0-9a-f]{6}$/i.test(colorAt(el, i, parts[i])) ? colorAt(el, i, parts[i]) : colorAt(el, i)} onChange={(e) => setAt(i, e.target.value)} className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0" aria-label={`Colour for ${n}`} />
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

function ActivityFields({ el, update, placing = null, onPlace, onPickPicture }: { el: ActivityElement; update: Update; placing?: number | null; onPlace?: (index: number | null) => void; onPickPicture?: () => void }) {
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
      <div>
        <label className={label}>Kind</label>
        <select className={input} value={el.kind} onChange={(e) => set({ kind: e.target.value as ActivityElement['kind'] })}>
          <option value="sort">Sort: drag each item into its group</option>
          <option value="order">Order: tap the steps in the right order</option>
          <option value="cards">Cards: guess, then flip to check</option>
          <option value="hotspots">Explore: tap spots on a picture</option>
          <option value="slider">Slider: move it and watch what changes</option>
          <option value="answer">Type the answer: math, spelling, short facts</option>
          <option value="blank">Fill in the blank: a sentence with a word missing</option>
          <option value="match">Match the pairs: a word and what goes with it</option>
        </select>
      </div>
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
        <LinesField id="act-steps" title="Steps, in the RIGHT order (they're shuffled for the learner)" hint="One step per line, first to last"
          initial={items.map((i) => i.text).join('\n')} onLines={(l) => set({ items: l.slice(0, 8).map((c) => ({ text: c[0] })) })} />
      )}
      {el.kind === 'cards' && (
        <LinesField id="act-cards" title="Cards (up to 8)" hint="Front (the question or guess) | Back (the answer)"
          initial={items.map((i) => join(i.text, i.back)).join('\n')} onLines={(l) => set({ items: l.slice(0, 8).map((c) => ({ text: c[0], back: c[1] || undefined })) })} />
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
        <LinesField id="act-pairs" title="Pairs (2 to 6)" hint="Left (the word) | Right (what goes with it)"
          initial={items.map((i) => join(i.text, i.back)).join('\n')} onLines={(l) => set({ items: l.slice(0, 6).map((c) => ({ text: c[0], back: c[1] || undefined })) })} />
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
      {(el.kind === 'sort' || el.kind === 'cards' || el.kind === 'match') && (
        <ColorsField el={el} update={update} names={el.kind === 'sort' ? (el.groups ?? []) : items.map((it) => it.text)} />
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
          : <span className="w-20 h-14 rounded-md bg-slate-100 border border-dashed border-slate-400 text-[10px] text-slate-500 flex items-center justify-center">No picture</span>}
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
