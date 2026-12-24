'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { deckAbout, deckSections, findCrossSectionRepeats, type Repeat } from '@/lib/lessonOverlap';
import SlideCanvas from '@/components/canvas/SlideCanvas';
import { loadDeck } from '@/lib/canvas/loadDeck';
import { DEFAULT_LESSON } from '@/lib/canvas/lessons';
import { speakingOrder, spokenText as spokenWords, topicIndexes } from '@/lib/canvas/queue';
import type { Deck, SlideElement } from '@/lib/canvas/types';
import { introText, startsTopic } from '@/lib/canvas/intro';

/*
 * /lessonReview (?lesson=<id>, &preview=1 or &preview=ai for editors): the
 * canvas deck a lesson plays, as a readable document.
 *
 * Readable copy of the current lesson, for checking facts, tone and length
 * without clicking through the presentation. Shows what's on screen AND what's
 * spoken for every slide, flags facts repeated across topics, and prints
 * cleanly (Print / Save as PDF).
 */

const WORDS_PER_MINUTE = 150;   // text-to-speech pace, roughly

function minutes(words: number) {
  const m = words / WORDS_PER_MINUTE;
  return m < 1 ? `${Math.round(m * 60)} sec` : `${m.toFixed(1)} min`;
}

const shownText = (el: SlideElement) => (el.type === 'text' ? el.text : el.alt ? `[image] ${el.alt}` : '[image]');
/** A picture's caption as the lesson shows it, or null (none, or turned off). */
const captionOf = (el: SlideElement) => (el.type === 'image' && !el.captionOff && el.caption?.trim()) || null;

export default function LessonReview() {
  const [deck, setDeck] = useState<Deck | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [which, setWhich] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const lesson = params.get('lesson') || DEFAULT_LESSON.id;
    const pv = params.get('preview');
    const preview = pv === 'ai' ? 'ai' : pv ? 'draft' : null;
    setWhich(preview === 'ai' ? 'AI deck' : preview ? 'saved draft' : 'what learners get now');
    loadDeck(lesson, preview).then(({ deck }) => setDeck(deck)).catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  if (error) return <div className="p-10 text-red-700">Could not load the lesson: {error}</div>;
  if (!deck) return <div className="p-10 text-slate-700">Loading the lesson…</div>;

  const topics = topicIndexes(deck.slides);
  const words = (t: string) => (t.trim() ? t.trim().split(/\s+/).length : 0);
  const slideWords = deck.slides.map((s) => speakingOrder(s).reduce((n, e) => n + words(spokenWords(e)), 0));
  // Topic introductions are said too (before each topic's first slide)
  const introWords = deck.slides.reduce((n, s, i) => n + (startsTopic(deck.slides, i) && !s.intro?.off ? words(introText(s)) : 0), 0);
  const totalWords = slideWords.reduce((a, b) => a + b, 0) + introWords + words(deck.recap ?? '');
  const repeats: Repeat[] = findCrossSectionRepeats(deckSections(deck), deckAbout(deck));
  const where = (r: Repeat['a']) => `Topic ${r.section + 1} · slide ${r.step + 1}`;
  const source = deck.source === 'hand' ? 'hand-made' : 'AI-made';

  return (
    <div className="min-h-screen bg-white text-slate-900">
      <style>{`@media print { .no-print { display: none !important; } section, li { break-inside: avoid-page; } }`}</style>
      <div className="max-w-5xl mx-auto px-6 py-10">
        <div className="flex items-start justify-between gap-4 mb-6">
          <div>
            <h1 className="text-3xl font-bold">Lesson review: {deck.title}</h1>
            <p className="text-slate-600 mt-1">
              {which} · {source} · {topics[topics.length - 1] + 1} topics · {deck.slides.length} slides · about {minutes(totalWords)} of narration
              {deck.updatedAt ? ` · updated ${new Date(deck.updatedAt).toLocaleString()}${deck.updatedBy ? ` by ${deck.updatedBy}` : ''}` : ''}
            </p>
          </div>
          <div className="no-print flex gap-2 shrink-0">
            <Link href={`/presentation?lesson=${deck.lessonId}`} className="px-4 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-sm">Open presentation</Link>
            <button onClick={() => window.print()} className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm">Print / Save as PDF</button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 mb-8 text-sm text-slate-700">
          <b>How to read this:</b> each slide lists its elements in the order the professor speaks them.{' '}
          <span className="text-blue-800">On screen</span> is what the learner sees, <span className="text-emerald-800">Spoken</span> what the professor says,{' '}
          <span className="text-amber-800">Plain</span> what plays for &quot;simpler please&quot;.{' '}
          <span className="text-sky-800">Introduction</span> is said before each topic&apos;s first slide; a <span className="text-blue-800">Caption</span> shows under its picture. <span className="text-violet-700">✨ AI</span> marks words the AI wrote.
          Minutes are estimated at {WORDS_PER_MINUTE} spoken words per minute.
          <span className="no-print"> Other versions: <a className="underline" href={`?lesson=${deck.lessonId}&preview=1`}>saved draft</a> · <a className="underline" href={`?lesson=${deck.lessonId}&preview=ai`}>AI deck</a> (editors) · <a className="underline" href="?classic=1">old-format lesson</a>.</span>
        </div>

        <section className="mb-10">
          <h2 className="text-xl font-bold mb-2">
            Repeated across topics {repeats.length ? <span className="text-red-600">({repeats.length})</span> : <span className="text-green-700">(none found)</span>}
          </h2>
          {repeats.length > 0 && (
            <ul className="space-y-2 text-sm">
              {repeats.map((r, k) => (
                <li key={k} className="rounded-lg border border-red-200 bg-red-50 px-3 py-2">
                  <b>{where(r.a)}</b> “{r.a.text}” ↔ <b>{where(r.b)}</b> “{r.b.text}” <span className="text-slate-500"> — {r.why}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {deck.slides.map((s, i) => {
          const order = speakingOrder(s);
          const silent = s.elements.filter((e) => !order.includes(e));
          const newTopic = i === 0 || topics[i] !== topics[i - 1];
          return (
            <section key={s.id} className="mb-8">
              {newTopic && (
                <h2 className="text-2xl font-bold border-b-2 border-slate-200 pb-2 mb-4 mt-10">
                  Topic {topics[i] + 1}: {s.topic || '(no topic yet)'} {s.topicByAI && <span className="text-sm text-violet-700">✨ AI-named</span>}
                </h2>
              )}
              {/* the topic's introduction: said before its first slide, with the title card */}
              {newTopic && (
                <p className="text-sm mb-3 rounded-lg bg-sky-50 border border-sky-100 px-3 py-2">
                  <span className="text-sky-800 font-semibold">Introduction</span>{' '}
                  {s.intro?.off ? <span className="text-slate-500">(turned off for this topic)</span>
                    : introText(s) ? <>
                      <span className="text-slate-500">({words(introText(s))} words{s.intro?.sayByAI && <span className="text-violet-700"> ✨ AI</span>}):</span> {introText(s)}
                    </> : <span className="text-slate-500">(not written yet: the AI writes one when the lesson is saved)</span>}
                </p>
              )}
              <div className="flex gap-4 items-start rounded-xl border border-slate-200 p-4">
                <div className="w-64 shrink-0">
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">Slide {i + 1} · ~{minutes(slideWords[i])}</div>
                  <SlideCanvas slide={s} width="100%" shadow={false} />
                </div>
                <ol className="flex-1 min-w-0 space-y-3 text-sm">
                  {order.map((e, k) => (
                    <li key={e.id}>
                      <div className="text-xs font-semibold text-slate-500">#{k + 1}{e.queue ? ` (queue ${e.queue})` : ''}</div>
                      <p><span className="text-blue-800 font-semibold">On screen:</span> <span className="whitespace-pre-line">{shownText(e)}</span></p>
                      {captionOf(e) && <p><span className="text-blue-800 font-semibold">Caption{e.type === 'image' && e.captionByAI && <span className="text-violet-700"> ✨ AI</span>}:</span> {captionOf(e)}</p>}
                      <p><span className="text-emerald-800 font-semibold">Spoken</span> <span className="text-slate-500">({words(spokenWords(e))} words){e.sayByAI && <span className="text-violet-700"> ✨ AI</span>}{!e.say && ' · reads the shown text (not written yet)'}:</span> {spokenWords(e)}</p>
                      {e.plain && <p><span className="text-amber-800 font-semibold">Plain{e.plainByAI && <span className="text-violet-700"> ✨ AI</span>}:</span> {e.plain}</p>}
                    </li>
                  ))}
                  {!order.length && <li className="text-slate-500">Nothing on this slide speaks (it stays up 5 seconds).</li>}
                  {silent.length > 0 && (
                    <li className="text-slate-500"><b>Silent:</b> {silent.map((e) => shownText(e) + (captionOf(e) ? ` (caption: ${captionOf(e)})` : '')).join(' · ')}</li>
                  )}
                </ol>
              </div>
            </section>
          );
        })}

        <section className="mt-10 rounded-xl border border-slate-200 p-4">
          <h2 className="text-xl font-bold mb-1">End-of-lesson recap {deck.recapByAI && <span className="text-sm text-violet-700">✨ AI</span>}</h2>
          <p className="text-sm">{deck.recap || <span className="text-slate-500">Not written yet (the AI writes it when the deck is published).</span>}</p>
        </section>
      </div>
    </div>
  );
}
