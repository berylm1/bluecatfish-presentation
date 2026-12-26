'use client';

import SlideCanvas from '@/components/canvas/SlideCanvas';
import { BANK_PER_TOPIC } from '@/lib/canvas/aiFields';
import type { Warning } from '@/lib/canvas/checks';
import type { DeckBank, Slide, SlideGuess } from '@/lib/canvas/types';
import { guessBoxes } from '@/lib/canvas/guess';
import { speakingOrder, spokenText } from '@/lib/canvas/queue';
import { onlyRepeats } from '@/lib/canvas/wordChecks';
import { CLASSMATES } from '@/lib/classmates';
import { AiBadge } from './AiBadge';
import Card from './Card';
import GrowText from './GrowText';
import { hint, small } from './ui';

// The side panel's "Intro & questions": what to look at on it, its topic's introduction, and its class questions; or, on the
// cover, what the cover is. (Its topic and background are quick settings: the row above the slide, BoxRow.tsx.)

export function SlideInspector({ slide, update, warnings, topicStart, introOn, bank, bankPending, slides, onBank, onGrowMedia, guessOn }: {
  slide: Slide;
  /** The first slide of its topic: it has the topic's introduction */
  topicStart?: boolean;
  /** This lesson has "guess first" (Lesson settings, Teacher) */
  guessOn?: boolean;
  /** The slide its topic starts on (1 = the first), when it isn't this one */
  introOn?: number;
  update: (patch: Partial<Slide>) => void;
  warnings: Warning[];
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
    <div className="flex flex-col gap-3" data-inspector="slide">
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
      {topicStart && (
        <Card tone="says" icon="speaker" title={<>Topic introduction <AiBadge show={slide.intro?.sayByAI && !slide.intro?.off} /></>} data-card="intro">
          <div>
          <GrowText id="slide-intro" aria-label="Topic introduction" fill={false} value={slide.intro?.say ?? ''} disabled={slide.intro?.off}
            placeholder={slide.intro?.off ? 'No introduction' : 'Blank: the AI writes one when you save'}
            onChange={(e) => update({ intro: { ...slide.intro, say: e.target.value || undefined, sayByAI: undefined } })} />
          <p className={hint}>Said before this slide, with the topic&apos;s name on a small title card.</p>
          <label className="flex items-center gap-2 text-sm text-slate-700 mt-2">
            <input type="checkbox" checked={!!slide.intro?.off} onChange={(e) => update({ intro: { ...slide.intro, off: e.target.checked || undefined } })} />
            No introduction for this topic
          </label>
          </div>
        </Card>
      )}
      {topicStart && guessOn && slides && <GuessCard slide={slide} slides={slides} update={update} />}
      {!topicStart && !!introOn && <p className="px-1 text-sm text-slate-700" data-intro-on>This topic’s introduction is on slide {introOn}, where the topic starts.</p>}
      {onBank && (
        <Card tone="shows" icon="raised-hand" title="Class questions" data-card="bank">
          <BankSection bank={bank} topic={slide.topic?.trim() ?? ''} pending={bankPending ?? []} onBank={onBank} slides={slides} />
        </Card>
      )}
    </div>
  );
}

/** The cover: what it is, and back to the one made from the lesson's details */
export function CoverInspector({ own, published, onReset }: {
  own: boolean; published: boolean; onReset: () => void;
}) {
  return (
    <div data-cover-inspector>
    <Card tone="shows" icon="book" title="The cover">
      <p className="text-sm text-slate-700">What people see first when they open the lesson (above its Start button), and the picture on its card on the Presentations page.
        {published ? ' Changes show there when you publish.' : ' The lesson shows on the Presentations page once it’s published.'}</p>
      <p className="text-xs text-slate-600">Click a box to change it, or add text and pictures with the buttons above. {own ? '' : 'This one is made from the lesson’s name, its one line and its first picture, until you change it.'}</p>
      {own && <button className={`${small} self-start`} onClick={onReset}>Start again from the lesson’s details</button>}
    </Card>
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
  const empty = new Set(mine.filter((q) => onlyRepeats(q.q, speakingOrder(q.slide).map(spokenText).join(' '))).map((q) => q.id));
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
          <p className="text-xs text-slate-600 mt-1">
            The classmates ask these, and a learner who asks something close gets the answer slide at once. Written by the AI when you save
            ({total} in the lesson{pending.length ? `; ${pending.length} topic${pending.length === 1 ? '' : 's'} still to write` : ''}).
          </p>
          {!topic ? <p className="text-xs text-slate-600 mt-1">This slide has no topic yet.</p> : (
            <details className="mt-1.5 rounded-md border border-slate-200" open={(mine.length > 0 && mine.length <= 3) || empty.size > 0}>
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
                        <button className="shrink-0 w-6 h-6 rounded text-slate-600 hover:bg-red-50 hover:text-red-700" title="Take this question out" aria-label="Take this question out"
                          onClick={() => edit(q.id, () => null)}>✕</button>
                      </div>
                      {empty.has(q.id) && <p className="rounded bg-amber-50 border border-amber-300 text-amber-950 px-1.5 py-1" data-empty-answer>The answer only says the question again. Ask it another way, or take it out.</p>}
                      {topicSlides.length > 0 && (
                        <label className="flex items-center gap-1.5 text-slate-600" title="The classmate asks it while this slide is up (or later in the topic)">
                          Asked on
                          <select className="px-1 py-0.5 rounded border border-slate-200 text-xs" value={q.anchor ?? ''} aria-label="The slide it's asked on"
                            onChange={(e) => edit(q.id, (x) => ({ ...x, anchor: e.target.value || undefined }))}>
                            <option value="">its closest slide (by its words)</option>
                            {topicSlides.map(({ s, n }) => <option key={s.id} value={s.id}>slide {n + 1}</option>)}
                          </select>
                        </label>
                      )}
                      <details>
                        <summary className="cursor-pointer text-slate-600">Answer slide {q.byAI ? '(AI)' : ''}</summary>
                        <div className="mt-1 rounded border border-slate-200 overflow-hidden pointer-events-none"><SlideCanvas slide={q.slide} width="100%" /></div>
                        <p className="mt-1 text-slate-600">{q.slide.elements.map((e) => e.say?.trim()).filter(Boolean).join(' ')}</p>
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

/** Guess first: what the teacher asks before this topic, and where in it the answer comes (lib/canvas/guess.ts) */
function GuessCard({ slide, slides, update }: { slide: Slide; slides: Slide[]; update: (patch: Partial<Slide>) => void }) {
  const g = slide.guess ?? {};
  const i = slides.findIndex((s) => s.id === slide.id);
  const boxes = i >= 0 ? guessBoxes(slides, i) : [];
  // (changed by a person: theirs from now on, the AI leaves it alone)
  const set = (patch: Partial<SlideGuess>) => {
    const next = { ...g, ...patch, byAI: undefined, from: undefined };
    update({ guess: next.ask || next.answer || next.others?.some(Boolean) || next.off ? next : undefined });
  };
  const line = 'w-full px-2.5 py-1.5 rounded-md border border-slate-400 bg-white text-sm text-slate-900 disabled:bg-slate-100 disabled:text-slate-500';
  const other = (n: number) => (
    <input className={line} value={g.others?.[n] ?? ''} maxLength={80} disabled={g.off} aria-label={`Another idea ${n + 1}`} placeholder="Another idea they might pick"
      onChange={(e) => { const o = [g.others?.[0] ?? '', g.others?.[1] ?? '']; o[n] = e.target.value; set({ others: o }); }} />
  );
  const missing = !g.off && !!g.ask?.trim() && !g.answer?.trim();
  return (
    <Card tone="says" icon="sparkle" title={<>Guess first <AiBadge show={!!g.byAI && !!g.ask && !g.off} /></>} data-card="guess">
      <div className="flex flex-col gap-2.5">
        <GrowText aria-label="What to guess" fill={false} minRows={2} value={g.ask ?? ''} disabled={g.off} maxLength={240}
          placeholder={g.off ? 'No guess for this topic' : g.byAI ? 'The AI found nothing here worth guessing. You can write one.' : 'Blank: the AI writes one when you save'}
          onChange={(e) => set({ ask: e.target.value || undefined })} />
        <p className={hint}>Asked after the introduction, in some topics (three a lesson at most). No score. Once the answer has been said, the teacher comes back to it.</p>
        <label className="flex flex-col gap-1 text-sm text-slate-800">The answer
          <input className={line} value={g.answer ?? ''} maxLength={80} disabled={g.off} aria-label="The answer" placeholder="A few words" onChange={(e) => set({ answer: e.target.value || undefined })} />
        </label>
        {missing && <p className="text-xs text-amber-900 bg-amber-50 border border-amber-300 rounded-md px-2.5 py-1.5">It isn’t asked until it has an answer.</p>}
        <div className="flex flex-col gap-1.5 text-sm text-slate-800">Two other ideas to pick from{other(0)}{other(1)}</div>
        <label className="flex flex-col gap-1 text-sm text-slate-800">The answer is said in
          <select className={line} disabled={g.off || !boxes.length} aria-label="The answer is said in" value={boxes.some(({ slide: s, el }) => s.id === g.slide && el.id === g.box) ? `${g.slide}:${g.box}` : ''}
            onChange={(e) => { const [s, b] = e.target.value.split(':'); set({ slide: s || undefined, box: b || undefined }); }}>
            <option value="">The end of the topic</option>
            {boxes.map(({ slide: s, el }) => {
              const words = (el.type === 'text' ? el.text : spokenText(el)).replace(/\s+/g, ' ').trim();
              return <option key={`${s.id}:${el.id}`} value={`${s.id}:${el.id}`}>Slide {slides.indexOf(s) + 1}: {words.length > 44 ? `${words.slice(0, 42)}…` : words}</option>;
            })}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={!!g.off} onChange={(e) => update({ guess: { ...g, off: e.target.checked || undefined } })} />
          No guess for this topic
        </label>
      </div>
    </Card>
  );
}
