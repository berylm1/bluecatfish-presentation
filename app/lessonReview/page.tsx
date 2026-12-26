'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { deckAbout, deckSections, findCrossSectionRepeats, type Repeat } from '@/lib/lessonOverlap';
import Icon from '@/components/Icon';
import LoadingScreen from '@/components/LoadingScreen';
import SlideCanvas from '@/components/canvas/SlideCanvas';
import { AiBadge } from '@/components/editor/AiBadge';
import { btn, input, primary, segment, segments, small } from '@/components/editor/ui';
import { loadDeck } from '@/lib/canvas/loadDeck';
import { DEFAULT_LESSON } from '@/lib/canvas/lessons';
import { shownWords, speakingOrder, spokenText as spokenWords, topicIndexes } from '@/lib/canvas/queue';
import type { Deck, SlideElement } from '@/lib/canvas/types';
import { gradeLevel, sentencesOf, wordsOf } from '@/lib/readability';
import { profileOf } from '@/lib/canvas/profile';
import { introText, startsTopic } from '@/lib/canvas/intro';
import { guessesFirst, guessFor } from '@/lib/canvas/guess';

/*
 * /lessonReview (?lesson=<id>, &preview=1 or &preview=ai for editors): the lesson to read, start to end, without
 * playing it: each slide with what the professor says about it, for checking facts, tone and length.
 *
 * At the top, what's worth a look: facts said twice, slides that talk a long time, sentences too long to follow by ear.
 * What's said is what stands out (it's what there is to read: the slide's own words are in its picture). The rest is a
 * tick away: the simpler words, and the details (what each part is about, word counts, captions, what's silent, which
 * words are the AI's). What's ticked is what prints.
 */

const WORDS_PER_MINUTE = 150;   // text-to-speech pace, roughly

function minutes(words: number) {
  const m = words / WORDS_PER_MINUTE;
  return m < 1 ? `${Math.round(m * 60)} sec` : `${m.toFixed(1)} min`;
}

const shownText = (el: SlideElement) => (el.type === 'text' ? el.text : el.alt ? `Picture: ${el.alt}` : el.type === 'image' ? 'A picture' : 'A chart or activity');
/** A picture's caption as the lesson shows it, or null (none, or turned off). */
const captionOf = (el: SlideElement) => (el.type === 'image' && !el.captionOff && el.caption?.trim()) || null;
const count = (t: string) => wordsOf(t).length;

/** A short stand-in for a text: another text, another number */
const fingerprint = (t: string) => { let h = 5381; for (let i = 0; i < t.length; i++) h = (h * 33 + t.charCodeAt(i)) | 0; return h.toString(36); };

const LONG_SLIDE = 60;   // seconds of talking on one slide
const LONG_SENTENCE = 30;   // words: hard to follow when it's heard, not read

type Which = 'live' | 'draft' | 'ai';
const VERSIONS: [Which, string, string][] = [['live', 'What learners get', ''], ['draft', 'Saved draft', '&preview=1'], ['ai', 'AI-made', '&preview=ai']];

export default function LessonReview() {
  const [deck, setDeck] = useState<Deck | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [which, setWhich] = useState<Which>('live');
  const [lessonId, setLessonId] = useState('');
  const [simpler, setSimpler] = useState(false);
  const [details, setDetails] = useState(false);
  const [find, setFind] = useState('');
  const [checked, setChecked] = useState<Record<string, string>>({});   // slide id → what it said when it was ticked
  const [allLooks, setAllLooks] = useState(false);
  const [here, setHere] = useState(0);   // the topic being read

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const lesson = params.get('lesson') || DEFAULT_LESSON.id;
    const pv = params.get('preview');
    const preview = pv === 'ai' ? 'ai' : pv ? 'draft' : null;
    setWhich(preview ?? 'live');
    setLessonId(lesson);
    loadDeck(lesson, preview).then(({ deck }) => setDeck(deck)).catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  // Which topic is on screen: marked in the list on the left
  useEffect(() => {
    if (!deck) return;
    const look = () => {
      const shown = [...document.querySelectorAll<HTMLElement>('[data-topic]')];
      const at = shown.findLast((e) => e.getBoundingClientRect().top < 160) ?? shown[0];
      if (at) setHere(Number(at.id.replace('topic-', '')) - 1);   // (searching: only some topics are on the page)
    };
    look();
    window.addEventListener('scroll', look, { passive: true });
    return () => window.removeEventListener('scroll', look);
  }, [deck, find]);

  // Slides ticked as checked, remembered in this browser; one that changes since needs another look
  const checkedKey = deck ? `lessonReview:${deck.lessonId}` : null;
  useEffect(() => {
    if (!checkedKey) return;
    try { setChecked(JSON.parse(localStorage.getItem(checkedKey) ?? '{}') ?? {}); } catch { setChecked({}); }
  }, [checkedKey]);
  const saidBy = useMemo(() => new Map((deck?.slides ?? []).map((s) => [s.id, fingerprint(JSON.stringify(s.elements.map((e) => [spokenWords(e), e.plain, shownText(e), captionOf(e)])))])), [deck]);
  const tickSlide = (id: string, on: boolean) => {
    const next = { ...checked };
    if (on) next[id] = saidBy.get(id) ?? ''; else delete next[id];
    setChecked(next);
    try { localStorage.setItem(checkedKey!, JSON.stringify(next)); } catch { /* (private window: until it's closed) */ }
  };
  const isChecked = (id: string) => checked[id] !== undefined && checked[id] === saidBy.get(id);

  // Worth a look: [slide, what about it]
  const looks = useMemo(() => (deck?.slides ?? []).flatMap((s, i): { i: number; what: string; words?: string }[] => {
    const said = speakingOrder(s).map(spokenWords);
    const seconds = Math.round((said.reduce((n, t) => n + wordsOf(t).length, 0) / WORDS_PER_MINUTE) * 60);
    const long = said.flatMap(sentencesOf).filter((x) => wordsOf(x).length > LONG_SENTENCE);
    return [...(seconds > LONG_SLIDE ? [{ i, what: `talks for ${seconds} seconds: maybe two slides?` }] : []), ...long.map((words) => ({ i, what: `a ${wordsOf(words).length}-word sentence, hard to follow by ear`, words }))];
  }), [deck]);

  const versions = (
    <nav className={segments} aria-label="Which version">
      {VERSIONS.map(([id, name, q]) => <a key={id} href={`?lesson=${encodeURIComponent(lessonId)}${q}`} aria-current={which === id ? 'page' : undefined} className={segment(which === id)}>{name}</a>)}
    </nav>
  );
  if (error) return (
    <main className="fixed inset-0 z-40 flex flex-col items-center justify-center gap-5 p-6 text-center text-white bg-gradient-to-br from-sky-950 via-slate-900 to-cyan-950" role="alert">
      <h1 className="text-3xl md:text-4xl font-bold">The lesson couldn’t open</h1>
      <p className="text-lg text-slate-200 max-w-xl">{error}</p>
      {versions}
      <Link href="/slideEditor" className="px-6 py-3 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-lg font-bold">Back to the editor</Link>
    </main>
  );
  if (!deck) return <LoadingScreen text="Loading the lesson review…" />;

  const topicAt = topicIndexes(deck.slides);
  const slideWords = deck.slides.map((s) => speakingOrder(s).reduce((n, e) => n + count(spokenWords(e)), 0));
  // Topic introductions are said too (before each topic's first slide)
  const introWords = deck.slides.reduce((n, s, i) => n + (startsTopic(deck.slides, i) && !s.intro?.off ? count(introText(s)) : 0), 0);
  const totalWords = slideWords.reduce((a, b) => a + b, 0) + introWords + count(deck.recap ?? '');
  const repeats: Repeat[] = findCrossSectionRepeats(deckSections(deck), deckAbout(deck));
  const where = (r: Repeat['a']) => `Topic ${r.section + 1}, slide ${r.step + 1}`;
  // The slides under their topics
  const needle = find.trim().toLowerCase();
  const has = (i: number) => !needle || [introText(deck.slides[i]), deck.slides[i].topic ?? '', ...deck.slides[i].elements.flatMap((e) => [spokenWords(e), e.plain ?? '', shownWords(e), captionOf(e) ?? ''])].join('\n').toLowerCase().includes(needle);
  /** Words that match but aren't on the page as it is: the simpler ones and what's in a picture or chart, shown while searching */
  const hit = (t?: string | null) => !!needle && !!t && t.toLowerCase().includes(needle);
  const foundOn = needle ? deck.slides.map((_, i) => i).filter(has) : null;
  /** Words with what's searched for marked */
  const mark = (t: string): ReactNode => (needle ? t.split(new RegExp(`(${needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi')).map((x, k) => (k % 2 ? <mark key={k} className="bg-amber-200 rounded-sm">{x}</mark> : x)) : t);
  const english = /^english/i.test(profileOf(deck)?.language ?? 'English');
  const grade = english ? gradeLevel(deck.slides.flatMap((s) => speakingOrder(s).map(spokenWords)).join(' ')) : null;
  const edit = (id: string) => `/slideEditor?lesson=${encodeURIComponent(deck.lessonId)}&slide=${encodeURIComponent(id)}`;
  const topics: { name: string; byAI?: boolean; slides: number[] }[] = [];
  deck.slides.forEach((s, i) => { if (i === 0 || topicAt[i] !== topicAt[i - 1]) topics.push({ name: s.topic || 'No topic yet', byAI: s.topicByAI, slides: [] }); topics[topics.length - 1].slides.push(i); });
  const tick = (on: boolean, set: (v: boolean) => void, name: string, id: string) => (
    <label className="flex items-center gap-2 text-sm font-medium cursor-pointer"><input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} data-show={id} className="w-4 h-4 accent-cyan-700" /> {name}</label>
  );

  return (
    <div className="min-h-screen bg-[#e9eef4] text-slate-900 print:bg-white" data-lesson-review>
      <style>{`@media print { section, li { break-inside: avoid-page; } }`}</style>
      <header className="bg-white border-b border-slate-300 print:border-0">
        <div className="max-w-[1360px] mx-auto px-6 py-4 flex flex-wrap items-center gap-x-6 gap-y-3">
          <div className="flex-1 min-w-64">
            <h1 className="text-2xl font-bold">{deck.title}<span className="hidden print:inline text-base font-normal"> ({VERSIONS.find(([id]) => id === which)![1].toLowerCase()})</span></h1>
            <p className="text-sm text-slate-600 mt-0.5">
              {topics.length} topics, {deck.slides.length} slides, about <b className="text-slate-900" title={`At ${WORDS_PER_MINUTE} spoken words a minute`}>{minutes(totalWords)}</b> of talking{grade !== null && <>, words at about <b className="text-slate-900" title="A US school grade, worked out from the length of the sentences and words. A rough guide: names like “Mississippi” count as hard words.">grade {grade}</b> level</>}
              {deck.updatedAt ? `. Changed ${new Date(deck.updatedAt).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}${deck.updatedBy ? ` by ${deck.updatedBy}` : ''}` : ''}{deck.source === 'hand' ? '' : '. Made by the AI'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 print:hidden">
            {versions}
            <Link href={`/presentation?lesson=${deck.lessonId}`} className={`${btn} h-9 flex items-center`}>Play the lesson</Link>
            <button onClick={() => window.print()} className={`${primary} h-9`} title="Prints what’s shown here (or saves it as a PDF)">Print or save as PDF</button>
          </div>
        </div>
      </header>

      <div className="max-w-[1360px] mx-auto px-6 py-6 grid gap-8 lg:grid-cols-[15rem_1fr] items-start print:block print:px-0">
        <aside className="hidden lg:flex flex-col gap-5 sticky top-6 print:!hidden">
          <label className="block">
            <span className="sr-only">Find in the lesson</span>
            <input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find in the lesson" className={input} data-find />
            {foundOn && <span className="block mt-1 text-sm text-slate-700" role="status">{foundOn.length ? `On ${foundOn.length} slide${foundOn.length === 1 ? '' : 's'}: only ${foundOn.length === 1 ? 'it is' : 'those are'} shown` : hit(deck.recap) ? 'Only in the summing up, at the end' : 'Not said or shown anywhere'}</span>}
          </label>
          <nav aria-label="Topics" className="rounded-xl bg-white border border-slate-300 p-2">
            <ol className="flex flex-col gap-0.5">
              {topics.map((t, n) => (
                <li key={n}><a href={`#topic-${n + 1}`} aria-current={here === n ? 'true' : undefined} className={`flex gap-2 px-2.5 py-2 rounded-lg text-sm leading-snug ${here === n ? 'bg-cyan-700 text-white font-semibold' : 'hover:bg-slate-100'}`}><span className="tabular-nums">{n + 1}.</span><span className="flex-1">{t.name}</span>{t.slides.every((i) => isChecked(deck.slides[i].id)) && <span title="All checked" className="mt-0.5 shrink-0"><Icon name="check-mark" size={14} /><span className="sr-only">, all checked</span></span>}</a></li>
              ))}
            </ol>
            {(() => { const n = deck.slides.filter((s) => isChecked(s.id)).length; return n > 0 && (
              <div className="mt-2 px-2.5 pt-2.5 pb-1 border-t border-slate-200 text-sm" data-checked><b>{n} of {deck.slides.length}</b> slides checked
                <div className="mt-1.5 h-1.5 rounded-full bg-slate-200 overflow-hidden"><div className="h-full bg-cyan-700" style={{ width: `${(n / deck.slides.length) * 100}%` }} /></div></div>); })()}
          </nav>
          <div className="rounded-xl bg-white border border-slate-300 p-3.5 flex flex-col gap-2.5">
            <h2 className="text-sm font-bold">Also show</h2>
            {tick(simpler, setSimpler, 'The simpler words', 'simpler')}
            {tick(details, setDetails, 'Details, and what the AI wrote', 'details')}
          </div>
        </aside>

        <main className="min-w-0 flex flex-col gap-6">
          <div className="lg:hidden flex flex-wrap gap-4 print:hidden">{tick(simpler, setSimpler, 'The simpler words', 'simpler-s')}{tick(details, setDetails, 'Details, and what the AI wrote', 'details-s')}</div>
          {!needle && (repeats.length + looks.length ? (
            <section className="rounded-xl bg-amber-50 border border-amber-300 p-4 text-sm" data-repeats>
              <h2 className="font-bold flex items-center gap-2"><Icon name="warning" size={16} /> Worth a look ({repeats.length + looks.length})</h2>
              <ul className="mt-2 flex flex-col gap-2">
                {repeats.map((r, k) => <li key={`r${k}`}><b>Said twice.</b> {where(r.a)}: “{r.a.text}” and {where(r.b).toLowerCase()}: “{r.b.text}” <span className="text-slate-700">({r.why})</span></li>)}
                {looks.map((l, k) => <li key={`l${k}`} className={allLooks || k < 5 ? '' : 'hidden print:list-item'}><a href={`#slide-${l.i + 1}`} className="font-bold underline">Slide {l.i + 1}</a>: {l.what}{l.words && <span className="block text-slate-700">“{l.words}”</span>}</li>)}
              </ul>
              {looks.length > 5 && <button className={`${small} mt-3 print:hidden`} onClick={() => setAllLooks(!allLooks)}>{allLooks ? 'Show fewer' : `Show all ${repeats.length + looks.length}`}</button>}
            </section>
          ) : <p className="flex items-center gap-2 text-sm text-slate-700" data-repeats><span className="w-5 h-5 rounded-full bg-emerald-200 text-emerald-900 flex items-center justify-center"><Icon name="check-mark" size={12} /></span> No fact is said twice, and nothing goes on too long.</p>)}

          {topics.map((t, n) => {
            const shown = t.slides.filter(has);
            if (!shown.length) return null;
            const s0 = deck.slides[t.slides[0]];
            const intro = introText(s0);
            const guess = guessesFirst(deck) ? guessFor(deck.slides, t.slides[0]) : null;
            return (
              <section key={n} id={`topic-${n + 1}`} data-topic className="flex flex-col gap-4 scroll-mt-6 !break-inside-auto">
                <h2 className="text-xl font-bold mt-2">{n + 1}. {mark(t.name)}{details && <AiBadge show={t.byAI} short />}</h2>
                {/* the topic's introduction: said before its first slide, with the title card */}
                <div className="rounded-xl bg-[#f8eedb] border border-[#e5cf9b] px-4 py-3" data-intro>
                  <h3 className="text-sm font-bold text-[#6b3f0b]">The professor introduces it{details && <AiBadge show={s0.intro?.sayByAI} short />}</h3>
                  <p className="mt-1 text-base leading-relaxed">{s0.intro?.off ? <span className="text-slate-700">Turned off for this topic.</span> : intro ? mark(intro) : <span className="text-slate-700">Not written yet: the AI writes one when the lesson is saved.</span>}</p>
                  {details && !s0.intro?.off && intro && <p className="text-xs text-slate-700 mt-1">{count(intro)} words</p>}
                  {/* guess first: asked after it, in some topics */}
                  {guess && (
                    <p className="mt-2 pt-2 border-t border-[#e5cf9b] text-base leading-relaxed" data-guess-line>
                      <b className="text-sm text-[#6b3f0b]">May ask for a guess:</b> {mark(guess.ask)} <span className="text-slate-700">({guess.answer}{guess.ideas.length > 1 ? `; or ${guess.ideas.filter((x) => x !== guess.answer).join(', ')}` : ''})</span>
                    </p>
                  )}
                </div>
                {shown.map((i) => {
                  const s = deck.slides[i];
                  const order = speakingOrder(s);
                  const silent = s.elements.filter((e) => !order.includes(e));
                  return (
                    <article key={s.id} id={`slide-${i + 1}`} className="scroll-mt-6 rounded-xl bg-white border border-slate-300 p-4 grid gap-5 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] items-start break-inside-avoid-page" data-review-slide>
                      <div>
                        <h3 className="text-sm font-bold mb-2 flex justify-between gap-2"><span>Slide {i + 1} <span className="ml-1 font-normal text-slate-600">{minutes(slideWords[i])}</span></span><span className="flex items-center gap-3 print:hidden">
                          <label className="flex items-center gap-1.5 font-medium cursor-pointer" title={checked[s.id] && !isChecked(s.id) ? 'It has changed since you checked it' : 'Tick it when you’ve read it (remembered in this browser)'}><input type="checkbox" className="w-4 h-4 accent-cyan-700" checked={isChecked(s.id)} onChange={(e) => tickSlide(s.id, e.target.checked)} data-check-slide />{checked[s.id] && !isChecked(s.id) ? <span className="text-amber-900 font-semibold">Changed since</span> : 'Checked'}</label>
                          <a href={edit(s.id)} className={`${small} !min-h-7 flex items-center`} data-edit-slide>Edit</a></span></h3>
                        <SlideCanvas slide={s} width="100%" shadow={false} />
                        {!details && s.elements.filter((e) => e.type !== 'text' && (hit(shownWords(e)) || hit(captionOf(e)))).map((e) => <p key={e.id} className="mt-2 text-xs text-slate-600"><b>On the slide:</b> {mark([shownWords(e), captionOf(e)].filter(Boolean).join('. Caption: '))}</p>)}
                        {!details && s.elements.filter((e) => e.type === 'text' && hit(e.text) && !hit(spokenWords(e))).map((e) => <p key={e.id} className="mt-2 text-xs text-slate-600"><b>On the slide:</b> {mark(shownWords(e))}</p>)}
                        {details && silent.length > 0 && <p className="mt-2 text-xs text-slate-600"><b>Shown, not talked about:</b> {silent.map((e) => shownText(e) + (captionOf(e) ? ` (caption: ${captionOf(e)})` : '')).join(' · ')}</p>}
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-[#6b3f0b] mb-2 flex items-center gap-1.5"><Icon name="speaker" size={15} /> The professor says</h4>
                        {!order.length && <p className="text-slate-600">Nothing: the slide stays up for 5 seconds.</p>}
                        <ol className="flex flex-col gap-3.5">
                          {order.map((e, k) => (
                            <li key={e.id} className="flex gap-3">
                              {order.length > 1 && <span className="shrink-0 w-6 h-6 rounded-full bg-[#f3e2b0] text-[#5a3408] text-sm font-bold flex items-center justify-center" aria-hidden>{k + 1}</span>}
                              <div className="min-w-0 flex-1">
                                {details && <p className="text-xs text-slate-600 whitespace-pre-line mb-1"><b className="text-[#134e5e]">About:</b> {shownText(e)}{captionOf(e) && <><br /><b className="text-[#134e5e]">Caption:</b> {captionOf(e)}{e.type === 'image' && <AiBadge show={e.captionByAI} short />}</>}</p>}
                                <p className="text-base leading-relaxed">{mark(spokenWords(e))}</p>
                                {details && <p className="text-xs text-slate-600 mt-0.5">{count(spokenWords(e))} words{e.queue ? `, place ${e.queue}` : ''}{!e.say && ', the words shown (none written yet)'}<AiBadge show={e.sayByAI} short /></p>}
                                {(simpler || hit(e.plain)) && e.plain && <p className="mt-1.5 pl-3 border-l-[3px] border-[#8fb0be] text-[15px] leading-relaxed text-slate-700" data-simpler><b className="text-[#134e5e]">Simpler:</b> {mark(e.plain)}{details && <AiBadge show={e.plainByAI} short />}</p>}
                              </div>
                            </li>
                          ))}
                        </ol>
                      </div>
                    </article>
                  );
                })}
              </section>
            );
          })}

          {(!needle || hit(deck.recap)) && <section className="rounded-xl bg-[#f8eedb] border border-[#e5cf9b] px-4 py-3">
            <h2 className="text-sm font-bold text-[#6b3f0b]">At the end, the professor sums up{details && <AiBadge show={deck.recapByAI} short />}</h2>
            <p className="mt-1 text-base leading-relaxed">{deck.recap ? mark(deck.recap) : <span className="text-slate-700">Not written yet: the AI writes it when the lesson is published.</span>}</p>
          </section>}
        </main>
      </div>
    </div>
  );
}
