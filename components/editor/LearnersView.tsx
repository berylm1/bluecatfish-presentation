'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Icon, { type IconName } from '@/components/Icon';
import SlideCanvas from '@/components/canvas/SlideCanvas';
import type { SlideStats } from '@/lib/canvas/slideStats';
import type { QuestionGroup } from '@/lib/canvas/askedQuestions';
import type { Deck } from '@/lib/canvas/types';
import { shownWords } from '@/lib/canvas/queue';
import BigDialog from './BigDialog';
import { downloadCsv, MIN_LEARNERS, quizTone, TONE, toneOf, trouble, type AskedData, type QuizIdeasData, type Tone } from './LearnerStats';
import { btn, primary, segment, segments, small } from './ui';

const BAR: Record<Tone, string> = { bad: '#dc2626', warn: '#f0b429', ok: '#6fbf9b', few: '#a3b1c2' };
const s1 = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
type CanvasSlide = Deck['slides'][number];
type View = 'slides' | 'quiz' | 'asked' | 'hands';

/** A share, as a small coloured label */
const Share = ({ tone, children }: { tone: Tone; children: ReactNode }) => <span className={`shrink-0 min-w-14 text-center rounded-md px-1.5 py-0.5 text-sm font-bold tabular-nums ${TONE[tone]}`}>{children}</span>;
const Empty = ({ children }: { children: ReactNode }) => <p className="py-6 text-center text-slate-600">{children}</p>;

/**
 * How learners did, over the editor. At the top four answers in words (the slides, the quiz, what was asked, the hands-on
 * boxes): each opens its list below. On the right, the slide picked in any of them: its picture and what happened there.
 * (Was: everything at once, small, in a strip squeezed under the slide.)
 */
export default function LearnersView({ title, all, days, loading, onDays, slides, start, asked, quiz, fixing, onOpenSlide, onFix, onDismiss, onClose }: {
  title: string;
  /** Other days to look at, and whether they're on their way */
  loading: boolean; onDays: (days: number) => void;
  all: Record<string, SlideStats>; days: number; slides: CanvasSlide[];
  /** The slide open in the editor: shown first if learners got stuck on it (else the one they got most stuck on) */
  start: number;
  asked: AskedData | null; quiz: QuizIdeasData | null;
  fixing: boolean;
  onOpenSlide: (index: number) => void;
  onFix: (g: QuestionGroup) => void; onDismiss: (g: QuestionGroup) => void; onClose: () => void;
}) {
  const [view, setView] = useState<View>('slides');
  const [measure, setMeasure] = useState<'stuck' | 'time'>('stuck');
  const stats = slides.map((s) => all[s.id]);
  const seen = Math.max(0, ...stats.map((s) => s?.learners ?? 0));
  // The slides to look at, worst first
  const hard = stats.map((s, i) => ({ s, i })).filter((x): x is { s: SlideStats; i: number } => !!x.s && x.s.learners >= MIN_LEARNERS && x.s.share >= 0.15).sort((a, b) => b.s.share - a.s.share);
  const [at, setAt] = useState(() => (hard.length && !hard.some((x) => x.i === start) ? hard[0].i : start));
  const where = new Map(slides.map((s, i) => [s.id, i]));
  const groups = asked && asked !== 'loading' ? asked.groups.filter((g) => where.has(g.slide)) : [];
  const boxes = stats.map((s, i) => ({ i, h: s?.handsOn })).filter((b): b is { i: number; h: NonNullable<SlideStats['handsOn']> } => !!b.h && b.h.started > 0).sort((a, b) => trouble(b.h) - trouble(a.h) || b.h.skipped - a.h.skipped);
  const ideas = quiz && quiz !== 'loading' ? quiz.ideas : [];
  const right = ideas.reduce((n, i) => n + i.right, 0), answers = ideas.reduce((n, i) => n + i.answers, 0);
  const bad = hard.filter((x) => x.s.share >= 0.35).length;
  const badBoxes = boxes.filter((b) => toneOf(trouble(b.h), b.h.started) === 'bad').length;

  // (one or two learners say nothing about a slide: that's not the same as fine)
  const enough = stats.some((s) => s && s.learners >= MIN_LEARNERS), enoughBoxes = boxes.some((b) => b.h.started >= MIN_LEARNERS);
  const eye = hard.length - bad;
  const quizFailed = !!quiz && quiz !== 'loading' && !!quiz.error, askedFailed = !!asked && asked !== 'loading' && !!asked.error;
  const waiting = loading || !quiz || quiz === 'loading' || !asked || asked === 'loading';

  const tiles: { id: View; icon: IconName; name: string; big: string; line: string }[] = [
    { id: 'slides', icon: 'confused', name: 'Slides', big: !seen ? 'No data yet' : bad ? `${bad} to look at` : eye ? `${eye} to keep an eye on` : enough ? 'All fine' : 'Too few to say', line: bad && eye ? `and ${eye} to keep an eye on` : seen && !enough ? `it takes ${MIN_LEARNERS} learners on a slide` : seen ? 'where learners got stuck' : `in the last ${days} days` },
    { id: 'quiz', icon: 'checklist', name: 'Quiz at the end', big: quiz === 'loading' ? 'Working it out…' : quizFailed ? 'Couldn’t load' : answers ? `${pct(right, answers)}% right` : 'No answers yet', line: ideas.length ? `hardest: ${ideas[0].name}` : 'which ideas they still miss' },
    { id: 'asked', icon: 'raised-hand', name: 'Questions', big: asked === 'loading' ? 'Looking…' : askedFailed ? 'Couldn’t load' : groups.length ? `${groups.length} repeated` : 'None repeated', line: `by ${asked && asked !== 'loading' ? asked.min : 3} or more learners` },
    { id: 'hands', icon: 'hands-on-activity', name: 'Hands-on', big: !boxes.length ? 'No data yet' : badBoxes ? `${badBoxes} to look at` : enoughBoxes ? 'All fine' : 'Too few to say', line: 'skipped, or needing help' },
  ];

  // Another list: the slide on the right is the first one in it
  const openView = (id: View) => {
    setView(id);
    const first = id === 'slides' ? hard[0]?.i : id === 'hands' ? boxes[0]?.i : where.get((id === 'quiz' ? ideas[0] : groups[0])?.slide ?? '');
    if (id !== view && first !== undefined) setAt(first);
  };
  const step = (by: number) => setAt((i) => Math.max(0, Math.min(slides.length - 1, i + by)));
  // The four answers in a few lines, to paste in a message or the thesis's notes
  const [copied, setCopied] = useState(false);
  const summary = () => [
    `How learners did on “${title}” (${s1(seen, 'learner')}, last ${days} days)`,
    hard.length ? `Got stuck most: ${hard.slice(0, 5).map(({ s, i }) => `slide ${i + 1}${slides[i].topic ? `, ${slides[i].topic!.trim()}` : ''} (${s.struggled} of ${s.learners})`).join('; ')}.` : enough ? 'No slide stood out as hard.' : 'Too few learners to say which slides were hard.',
    quizFailed ? '' : answers ? `Quiz at the end: ${pct(right, answers)}% right. Hardest: ${ideas.slice(0, 3).map((x) => `${x.name} (${pct(x.right, x.answers)}%)`).join(', ')}.` : 'Quiz at the end: no answers yet.',
    askedFailed ? '' : groups.length ? `Questions that keep coming up: ${groups.map((g) => `${g.label} (${s1(g.learners, 'learner')}, slide ${where.get(g.slide)! + 1})`).join('; ')}.` : 'No question keeps coming up.',
    boxes.length ? `Hands-on boxes most skipped or needing help: ${boxes.slice(0, 3).map((b) => `slide ${b.i + 1} (${Math.round(trouble(b.h) * 100)}%)`).join(', ')}.` : '',
  ].filter(Boolean).join('\n');
  const copy = async () => { try { await navigator.clipboard.writeText(summary()); setCopied(true); window.setTimeout(() => setCopied(false), 2000); } catch { window.prompt('Copy this:', summary()); } };
  const slideName = (i: number) => `Slide ${i + 1}`;
  /** A row of a list: click it to see its slide on the right */
  const row = (i: number | undefined, key: string, inside: ReactNode) => (
    <li key={key}>
      <button onClick={() => i !== undefined && setAt(i)} disabled={i === undefined} aria-pressed={i === at} className={`w-full flex items-center gap-3 px-3 py-2.5 text-left ${i === at ? 'bg-[#d5e6ef]' : 'hover:bg-slate-50'}`}>{inside}</button>
    </li>
  );
  const list = 'rounded-lg border border-slate-300 divide-y divide-slate-200 overflow-hidden';
  const top = Math.max(1, ...stats.map((s) => (measure === 'time' ? s?.avgSeconds ?? 0 : (s?.share ?? 0) * 100)));
  const total = stats.reduce((n, s) => n + (s?.avgSeconds ?? 0), 0);

  const lists: Record<View, ReactNode> = {
    slides: !seen ? <Empty>Nobody has played this lesson in the last {days} days. A slide gets data once it’s published and played.</Empty> : (
      <>
        <div className="flex flex-wrap items-center gap-3">
          <h3 className="font-bold flex-1">{measure === 'stuck' ? 'Who got stuck, slide by slide' : `Time on each slide (about ${Math.round(total / 60)} min in all)`}</h3>
          <div className={segments} role="group" aria-label="What the bars show">
            <button className={segment(measure === 'stuck')} aria-pressed={measure === 'stuck'} onClick={() => setMeasure('stuck')}>Got stuck</button>
            <button className={segment(measure === 'time')} aria-pressed={measure === 'time'} onClick={() => setMeasure('time')} data-time>Time</button>
          </div>
        </div>
        <div className="flex items-end gap-1 h-44" role="list" data-slide-bars>
          {slides.map((sl, i) => {
            const s = stats[i];
            const v = measure === 'time' ? s?.avgSeconds ?? null : s?.learners ? Math.round(s.share * 100) : null;
            const color = measure === 'time' ? '#6b8fa3' : BAR[s ? toneOf(s.share, s.learners) : 'few'];
            return (
              <button key={sl.id} role="listitem" onClick={() => setAt(i)} aria-label={`${slideName(i)}: ${v === null ? 'no data yet' : measure === 'time' ? `${v} seconds` : `${s!.struggled} of ${s!.learners} got stuck`}`} title={`${slideName(i)}${sl.topic ? ` · ${sl.topic}` : ''}`}
                className={`flex-1 min-w-0 h-full flex flex-col justify-end items-stretch rounded-md ${i === at ? 'bg-[#d5e6ef] ring-2 ring-cyan-700' : 'hover:bg-slate-100'}`}>
                <span className="text-center text-xs tabular-nums text-slate-800 leading-5">{v === null ? '' : measure === 'time' ? v : v >= 15 ? `${v}%` : ''}</span>
                <span className="block mx-1 rounded-t" style={{ background: color, height: v === null ? 2 : `${Math.max(2, (v / top) * 76)}%` }} />
                <span className={`text-center text-xs leading-6 tabular-nums ${i === at ? 'font-bold text-slate-950' : 'text-slate-600'}`}>{i + 1}</span>
              </button>
            );
          })}
        </div>
        <h3 className="font-bold">{hard.length ? 'Look at these first' : enough ? 'Nothing stands out' : 'Too few learners to say'}</h3>
        {hard.length > 0 && (
          <ul className={list} data-hard>
            {hard.map(({ s, i }) => row(i, slides[i].id, <>
              <Share tone={toneOf(s.share, s.learners)}>{Math.round(s.share * 100)}%</Share>
              <b className="shrink-0">{slideName(i)}</b><span className="truncate text-slate-600">{slides[i].topic}</span>
              <span className="ml-auto shrink-0 text-slate-700">{s.struggled} of {s.learners} got stuck</span>
            </>))}
          </ul>
        )}
        <p className="text-slate-600">{hard.length ? 'Nothing stands out on the others.' : enough ? 'Few learners got stuck on any slide.' : `It takes ${MIN_LEARNERS} learners on a slide before it says much.`}{stats.some((s) => s && s.learners > 0 && s.learners < MIN_LEARNERS) ? ` Grey: fewer than ${MIN_LEARNERS} learners, too few to say.` : ''}</p>
      </>
    ),
    quiz: quiz === 'loading' || !quiz ? <Empty>Working out the quiz…</Empty> : (
      <>
        <h3 className="font-bold">What learners still got wrong at the end <span className="font-normal text-slate-600">(hardest first, {s1(quiz.answers, 'answer')})</span></h3>
        {quiz.error && <p className="text-red-700">{quiz.error}</p>}
        {quiz.quizOn === false && <p className="text-slate-700" data-quiz-off>The end-of-lesson quiz is switched off{ideas.length ? ', so these are answers from before' : ''} (SHOW_END_QUIZ in lib/settings.ts, or this lesson’s own quiz setting). Switch it on to see which ideas learners still miss.</p>}
        {!ideas.length && !quiz.error && quiz.quizOn !== false && <Empty>No quiz answers in the last {days} days yet.</Empty>}
        {ideas.length > 0 && (
          <ul className={list} data-quiz-ideas>
            {ideas.map((s) => {
              const i = where.get(s.slide), p = pct(s.right, s.answers);
              return (
                <li key={s.id}>
                  <details>
                    <summary onClick={() => i !== undefined && setAt(i)} className={`flex items-center gap-3 px-3 py-2.5 cursor-pointer list-none ${i !== undefined && i === at ? 'bg-[#d5e6ef]' : 'hover:bg-slate-50'}`}>
                      <Share tone={quizTone(s)}>{p}%</Share>
                      <b className="truncate">{s.name}</b>
                      <span className="ml-auto shrink-0 text-slate-700">{s.right} of {s.answers} right{i !== undefined && ` · slide ${i + 1}`}</span>
                      <Icon name="chevron-down" size={14} className="shrink-0 text-slate-600" />
                    </summary>
                    <ul className="px-3 pb-2.5 pt-1 pl-20 flex flex-col gap-1 text-slate-700">{s.questions.map(([q, r, n]) => <li key={q}><b className="tabular-nums">{pct(r, n)}%</b> {q}</li>)}<li className="text-slate-600">{s1(s.learners, 'learner')}</li></ul>
                  </details>
                </li>
              );
            })}
          </ul>
        )}
      </>
    ),
    asked: asked === 'loading' || !asked ? <Empty>Looking at what learners asked…</Empty> : (
      <>
        <h3 className="font-bold">The same question, from {asked.min} or more learners</h3>
        {asked.error && <p className="text-red-700">{asked.error}</p>}
        {!groups.length && !asked.error && <Empty>No question has come up {asked.min} times yet.</Empty>}
        {groups.length > 0 && <ul className={list}>{groups.map((g) => row(where.get(g.slide), g.slide + g.keys.join('|'), <>
          <Share tone="warn">{g.learners}</Share><b className="shrink-0">{slideName(where.get(g.slide)!)}</b><span className="truncate">{g.label}</span><Icon name="chevron-right" size={14} className="ml-auto shrink-0 text-slate-600" />
        </>))}</ul>}
        {groups.length > 0 && <p className="text-slate-600">Click one: its slide, and a fix for it, are on the right.</p>}
      </>
    ),
    hands: !boxes.length ? <Empty>Nobody has reached a hands-on box in the last {days} days.</Empty> : (
      <>
        <h3 className="font-bold">Hands-on boxes <span className="font-normal text-slate-600">(most skipped or needing help first)</span></h3>
        <ul className={list} data-handson-overview>{boxes.map(({ i, h }) => row(i, slides[i].id, <>
          <Share tone={toneOf(trouble(h), h.started)}>{Math.round(trouble(h) * 100)}%</Share><b className="shrink-0">{slideName(i)}</b><span className="truncate text-slate-600">{slides[i].topic}</span>
          <span className="ml-auto shrink-0 text-slate-700">{h.done} of {h.started} finished · {h.skipped} skipped · {h.hints + h.steppedIn} needed help</span>
        </>))}</ul>
      </>
    ),
  };

  return (
    <BigDialog name="learners" title="How learners did" onClose={onClose} onStep={step} about={<span role="status">{loading ? 'Getting those days…' : s1(seen, 'learner')}</span>}
      actions={<>
        <select className="h-9 px-2 rounded-md border border-slate-400 bg-white text-sm font-semibold" value={days} disabled={loading} aria-label="Which days" onChange={(e) => onDays(Number(e.target.value))} data-days>
          {[[7, 'Last 7 days'], [30, 'Last 30 days'], [90, 'Last 90 days'], [365, 'The last year']].map(([d, n]) => <option key={d} value={d}>{n}</option>)}
        </select><button className={`${btn} h-9`} onClick={copy} disabled={waiting} data-copy-summary title="The main points in a few lines, to paste in a message">{copied ? 'Copied' : 'Copy a summary'}</button><button className={`${btn} h-9`} onClick={() => downloadCsv(all, slides, days)} data-stats-csv title="Every slide’s numbers as a file that opens in Excel, Numbers or Google Sheets">Download as a spreadsheet</button></>}>
      <div className="flex-1 min-w-0 flex flex-col gap-3 p-4 overflow-y-auto">
        <div className="grid grid-cols-2 min-[1080px]:grid-cols-4 gap-3" role="tablist" aria-label="What to look at">
          {tiles.map((t) => (
            <button key={t.id} role="tab" aria-selected={view === t.id} onClick={() => openView(t.id)} data-tile={t.id}
              className={`text-left rounded-xl border px-4 py-3 bg-white ${view === t.id ? 'border-cyan-700 ring-2 ring-cyan-700' : 'border-slate-300 hover:border-slate-500'}`}>
              <span className="flex items-center gap-1.5 text-sm font-semibold text-[#134e5e]"><Icon name={t.icon} size={16} /> {t.name}</span>
              <span className="block text-xl font-bold mt-0.5">{t.big}</span>
              <span className="block text-sm text-slate-600 truncate">{t.line}</span>
            </button>
          ))}
        </div>
        <section role="tabpanel" aria-label={tiles.find((t) => t.id === view)!.name} className="flex-1 rounded-xl bg-white border border-slate-300 p-4 flex flex-col gap-3 text-sm">{lists[view]}</section>
      </div>
      {slides[at] && <SlideSide last={slides.length - 1} onStep={step} handsFirst={view === 'hands'} i={at} slide={slides[at]} stats={stats[at]} groups={groups.filter((g) => g.slide === slides[at].id)} fixing={fixing} onOpen={() => onOpenSlide(at)} onFix={onFix} onDismiss={onDismiss} />}
    </BigDialog>
  );
}

/** One slide: its picture, how it went in a sentence, where learners got stuck on it, and everything else that was noticed */
function SlideSide({ i, slide, stats: s, groups, fixing, handsFirst, last, onStep, onOpen, onFix, onDismiss }: {
  /** The hands-on box before the rest (it's what was asked about) */
  handsFirst: boolean;
  last: number; onStep: (by: number) => void;
  i: number; slide: CanvasSlide; stats: SlideStats | undefined; groups: QuestionGroup[]; fixing: boolean; onOpen: () => void; onFix: (g: QuestionGroup) => void; onDismiss: (g: QuestionGroup) => void;
}) {
  const h = s?.handsOn;
  const side = useRef<HTMLElement>(null);
  useEffect(() => { side.current?.scrollTo({ top: 0 }); }, [slide.id]);   // (another slide: from the top)
  const words = (box: string | null) => {
    const el = box ? slide.elements.find((e) => e.id === box) : null;
    const w = el ? shownWords(el).replace(/\s+/g, ' ').trim() : '';
    return box === null ? 'The slide itself' : w ? (w.length > 70 ? `${w.slice(0, 68)}…` : w) : 'A box that’s no longer here';
  };
  // What was noticed, in words; what never happened isn't listed
  const signs: [string, string | number | null | undefined, string?][] = !s ? [] : [
    ['Said “I’m lost”', s.lostClicks], ['Asked for simpler words', s.simpler], ['Heard a part again', s.repeats], ['Asked a question', s.questions],
    ['Looked puzzled', s.puzzledFace, 'Seen by the camera, for learners who allowed it'], ['Went quiet', s.boredFace, 'The camera saw a flat, bored face'], ['Looked away', s.away, 'Seen by the camera'],
    ['Offered help', s.helpOffered ? `${s.helpOffered} (${s.helpAccepted} said yes)` : 0, '“You look puzzled. Want me to go over that a different way?”'],
    ['Said how it went', s.selfCheck.got + s.selfCheck.kind + s.selfCheck.lost ? `${s.selfCheck.got} got it, ${s.selfCheck.kind} kind of, ${s.selfCheck.lost} lost` : 0],
    ['Time here, on average', s.avgSeconds === null ? null : `${s.avgSeconds} seconds`],
  ];
  const hands: [string, string | number, string?][] = !h ? [] : [
    ['Finished it', `${h.done} of ${h.started}`], ['Skipped it', h.skipped], ['Wrong moves', h.wrong, 'Drops in the wrong group, steps tapped out of order'],
    ['The professor stepped in', h.steppedIn, 'The same item wrong twice: the professor explained it'], ['Needed the hint', h.hints, '“I’m lost” or a puzzled face while doing it: the hand showed again'],
    ['Caught Finn’s mistake', h.finn ? `${h.finnCaught} of ${h.finn}` : 0, 'Finn put an item in the wrong group (or guessed wrong) for the learner to catch'],
    ['Time to finish, on average', h.avgSeconds === null ? 0 : `${h.avgSeconds} seconds`],
  ];
  const table = (rows: [string, string | number | null | undefined, string?][]) => (
    <dl className="divide-y divide-slate-200">{rows.filter(([, v]) => v).map(([k, v, why]) => <div key={k} title={why} className="flex justify-between gap-3 py-1.5"><dt className="text-slate-700">{k}</dt><dd className="font-bold text-right">{v}</dd></div>)}</dl>
  );
  const part = 'rounded-xl bg-white border border-slate-300 p-3.5 flex flex-col gap-2 text-sm';
  const most = Math.max(1, ...(s?.meter?.boxes ?? []).map((b) => b.avg));
  return (
    <aside ref={side} className="w-[24rem] max-[1000px]:w-[19rem] shrink-0 border-l border-slate-300 bg-[#dfe7ef] p-4 overflow-y-auto flex flex-col gap-3" data-slide-side>
      <div className="flex items-center gap-2"><h3 className="text-base font-bold">Slide {i + 1}</h3><span className="flex-1 flex">
        {([-1, 1] as const).map((by) => <button key={by} disabled={by < 0 ? i === 0 : i === last} onClick={() => onStep(by)} aria-label={by < 0 ? 'The slide before' : 'The next slide'} title={by < 0 ? 'The slide before (left arrow)' : 'The next slide (right arrow)'} className="w-8 h-8 rounded-md hover:bg-white disabled:opacity-35 flex items-center justify-center"><Icon name="chevron-right" size={16} className={by < 0 ? 'rotate-180' : ''} /></button>)}
      </span><button className={primary} onClick={onOpen} data-open-slide>Edit this slide</button></div>
      <div className="shrink-0"><SlideCanvas slide={slide} width="100%" shadow={false} /></div>
      {!s || !s.learners ? <p className="text-sm text-slate-700">No learner has reached this slide yet.</p> : (
        <p className="text-base"><b>{s.struggled} of {s.learners}</b> learners got stuck here{s.learners < MIN_LEARNERS ? ' (too few to say much)' : ''}.</p>
      )}
      {groups.map((g) => (
        <section key={g.keys.join('|')} className={`${part} ${handsFirst ? 'order-3' : 'order-2'}`} data-asked-group>
          <h4><b>{g.learners} learners asked:</b> {g.label}</h4>
          <ul className="flex flex-col gap-1 text-slate-700">{g.examples.map((q) => <li key={q} className="pl-2.5 border-l-[3px] border-[#e5cf9b]">“{q}”</li>)}</ul>
          <div className="flex gap-2">
            <button className="min-h-8 px-3 rounded-md bg-[#c3b8e6] hover:bg-[#b3a5df] text-violet-950 text-xs font-bold flex items-center gap-1.5 disabled:opacity-50" disabled={fixing} onClick={() => onFix(g)} data-asked-fix title="The AI rewrites this slide so it answers this (Ctrl+Z puts the old one back)"><Icon name="sparkle" size={14} />{fixing ? 'Rewriting…' : 'Rewrite the slide to answer it'}</button>
            <button className={small} onClick={() => onDismiss(g)} data-asked-dismiss title="Hide it: these questions don’t count again (new ones do)">Dismiss</button>
          </div>
        </section>
      ))}
      {!!s?.meter?.boxes.length && (
        <section className={`${part} order-3`} data-meter-row>
          <h4 className="font-bold" title="The confusion meter’s points: “I’m lost” 3, “simpler please” 2, a hands-on mistake 1… averaged over the learners">Where on the slide</h4>
          <ul className="flex flex-col gap-2.5">{s.meter.boxes.map((b) => (
            <li key={b.box ?? ''}>
              <span className="flex gap-2"><span className="flex-1 min-w-0 truncate" title={words(b.box)}>{words(b.box)}</span><b className="shrink-0">{b.stuck ? `${b.stuck} stuck` : 'nobody stuck'}</b></span>
              <span className="mt-1 block h-2 rounded-full bg-slate-200 overflow-hidden" title={`${b.avg} confusion points on average`}><span className="block h-full rounded-full bg-[#f0b429]" style={{ width: `${Math.round((b.avg / most) * 100)}%` }} /></span>
            </li>
          ))}</ul>
          <p className="text-xs text-slate-600">Confusion points on the whole slide: {s.meter.avgPoints} on average ({s1(s.meter.learners, 'learner')})</p>
        </section>
      )}
      {h && (
        <section className={`${part} ${handsFirst ? 'order-2' : 'order-3'}`} data-hands>
          <h4 className="font-bold">The hands-on box</h4>
          {table(hands)}
          {(h.wrongAnswers ?? []).length > 0 ? (
            <div data-wrong-answers><b>What learners answered wrong</b>
              <ul className="mt-1 flex flex-col gap-1">{h.wrongAnswers.map((w) => <li key={w.question}>{w.question} <span className="text-slate-700">{w.answers.map(([a, n], k) => <span key={a}>{k ? ' · ' : ''}<b className="text-red-800">{a}</b>{n > 1 ? ` (${n} times)` : ''}</span>)}</span></li>)}</ul>
            </div>
          ) : h.hardest.length > 0 && <p>Trickiest: {h.hardest.map(([item, n], k) => <span key={item}>{k ? ', ' : ''}<b>{item}</b> ({n})</span>)}</p>}
        </section>
      )}
      {s && signs.some(([, v]) => v) && <section className={`${part} order-4`}><h4 className="font-bold">What was noticed</h4>{table(signs)}</section>}
    </aside>
  );
}
