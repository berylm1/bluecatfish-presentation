'use client';

import type { ReactNode } from 'react';
import SlideCanvas from '@/components/canvas/SlideCanvas';
import { BANK_PER_TOPIC } from '@/lib/canvas/aiFields';
import type { Warning } from '@/lib/canvas/checks';
import type { DeckBank, Slide } from '@/lib/canvas/types';
import { CLASSMATES } from '@/lib/classmates';
import { AiBadge } from './AiBadge';
import GrowText from './GrowText';
import { hint, input, label, small } from './ui';

// The side panel with no box selected: the slide's own settings, or the cover's.

/** A slide's background: a colour, or a picture over it */
function Background({ slide, fallback, onPick, update }: { slide: Slide; fallback: string; onPick: () => void; update: (patch: Partial<Slide>) => void }) {
  const color = /^#[0-9a-f]{6}$/i.test(slide.background?.color ?? '') ? slide.background!.color! : fallback;
  return (
    <div>
      <span className={label}>Background</span>
      <div className="flex items-center gap-2">
        <input type="color" aria-label="Background colour" className="h-9 w-14 shrink-0 p-1 rounded-md border border-slate-300 bg-white cursor-pointer" value={color}
          onChange={(e) => update({ background: { ...slide.background, color: e.target.value } })} />
        <button className={`${small} min-h-9 flex-1`} onClick={onPick}>{slide.background?.image ? 'Change the picture' : 'Use a picture'}</button>
        {slide.background?.image && <button className={`${small} min-h-9`} onClick={() => update({ background: { ...slide.background, image: undefined } })}>Remove it</button>}
      </div>
    </div>
  );
}

/** A named group of fields, set apart by a line */
const Group = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="pt-4 border-t border-slate-200 flex flex-col gap-3">
    <h4 className="text-sm font-bold text-slate-900">{title}</h4>
    {children}
  </section>
);

export function SlideInspector({ slide, update, warnings, onPickBackground, topicStart, bank, bankPending, slides, onBank, onGrowMedia }: {
  slide: Slide;
  /** The first slide of its topic: it has the topic's introduction */
  topicStart?: boolean;
  update: (patch: Partial<Slide>) => void;
  warnings: Warning[];
  onPickBackground: () => void;
  /** The question bank, the topics it still has to write (on save), and a change to it */
  bank?: DeckBank;
  bankPending?: string[];
  /** The lesson's slides (for a class question's slide) */
  slides?: Slide[];
  onBank?: (change: (bank: DeckBank | undefined) => DeckBank | undefined) => void;
  /** Grow the slide's pictures into its empty space (on the layer being edited) */
  onGrowMedia?: () => void;
}) {
  return (
    <div className="flex flex-col gap-4" data-inspector="slide">
      <p className="text-xs text-slate-600">Click a box on the slide to change it. Its settings are in the row above the slide.</p>
      {warnings.length > 0 && (
        <div className="flex flex-col gap-1.5" data-slide-checks>
          {warnings.map((w, i) => (
            <p key={i} className={`text-xs rounded-md px-2.5 py-2 border ${w.level === 'warn' ? 'text-amber-900 bg-amber-50 border-amber-300' : 'text-slate-700 bg-slate-50 border-slate-200'}`}>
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
      <div>
        <label className={label} htmlFor="slide-topic">Topic <AiBadge show={slide.topicByAI} /></label>
        <input id="slide-topic" className={input} value={slide.topic ?? ''} placeholder="Blank: the AI names it when you save"
          onChange={(e) => update({ topic: e.target.value || undefined, topicByAI: undefined })} />
        <p className={hint}>Only you see this. Slides in a row with the same topic are one topic (“next topic”, “go to”).</p>
      </div>
      {topicStart && (
        <div className="flex flex-col">
          <label className={label} htmlFor="slide-intro">Topic introduction <AiBadge show={slide.intro?.sayByAI && !slide.intro?.off} /></label>
          <GrowText id="slide-intro" fill={false} value={slide.intro?.say ?? ''} disabled={slide.intro?.off}
            placeholder={slide.intro?.off ? 'No introduction' : 'Blank: the AI writes one when you save'}
            onChange={(e) => update({ intro: { ...slide.intro, say: e.target.value || undefined, sayByAI: undefined } })} />
          <p className={hint}>Said before this slide, with the topic&apos;s name on a small title card.</p>
          <label className="flex items-center gap-2 text-sm text-slate-700 mt-2">
            <input type="checkbox" checked={!!slide.intro?.off} onChange={(e) => update({ intro: { ...slide.intro, off: e.target.checked || undefined } })} />
            No introduction for this topic
          </label>
        </div>
      )}
      <Background slide={slide} fallback="#ffffff" onPick={onPickBackground} update={update} />
      {onBank && (
        <Group title={`Class questions${slide.topic?.trim() ? ` in “${slide.topic.trim()}”` : ''}`}>
          <BankSection bank={bank} topic={slide.topic?.trim() ?? ''} pending={bankPending ?? []} onBank={onBank} slides={slides} />
        </Group>
      )}
    </div>
  );
}

/** The cover's settings: what it is, its background, and back to the one made from the lesson's details */
export function CoverInspector({ cover, own, published, update, onPickBackground, onReset }: {
  cover: Slide; own: boolean; published: boolean;
  update: (patch: Partial<Slide>) => void; onPickBackground: () => void; onReset: () => void;
}) {
  return (
    <div className="flex flex-col gap-4" data-cover-inspector>
      <p className="text-sm text-slate-700">What people see first when they open the lesson (above its Start button), and the picture on its card on the Presentations page.
        {published ? ' Changes show there when you publish.' : ' The lesson shows on the Presentations page once it’s published.'}</p>
      <p className="text-xs text-slate-600">Click a box to change it, or add text and pictures with the buttons above. {own ? '' : 'This one is made from the lesson’s name, its one line and its first picture, until you change it.'}</p>
      <Background slide={cover} fallback="#0f172a" onPick={onPickBackground} update={update} />
      {own && <button className={`${small} self-start`} onClick={onReset}>Start again from the lesson’s details</button>}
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
