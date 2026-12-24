'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import SlideCanvas from '@/components/canvas/SlideCanvas';
import Icon from '@/components/Icon';
import type { LessonCard as Card } from '@/lib/canvas/publishedLessons';

// The age groups to filter by (a lesson is in a group when its ages overlap it)
const AGE_FILTERS: [string, number, number][] = [['Young children', 5, 7], ['Children', 8, 12], ['Teens', 13, 17], ['Adults', 18, 99]];
/** A card's ages ("10–14", "6+") as numbers */
const agesOf = (s: string): [number, number] => {
  const n = s.match(/\d+/g)?.map(Number) ?? [];
  return [n[0] ?? 0, s.includes('+') ? 99 : n[1] ?? n[0] ?? 99];
};
/** Words for searching, any alphabet, accents ignored */
const fold = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
const plain = (s: string) => fold(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/**
 * A card says each thing once: the name is on its cover; the line and the teacher are under it, where they're big enough to
 * read. So the cover on a card goes without those two (when it has them: people edit covers), and what's left is centred
 * in their place. (Was: the name and the line on the cover, in tiny letters, and both again right under it, cut short)
 */
function cardCover(c: Card): Card['cover'] {
  const below = [plain(c.pitch), plain(`A lesson with ${c.teacher}`)].filter(Boolean);
  const kept = c.cover.elements.filter((e) => !(e.type === 'text' && below.includes(plain(e.text))));
  if (!kept.length || kept.length === c.cover.elements.length) return c.cover;
  const down = (100 - Math.min(...kept.map((e) => e.y)) - Math.max(...kept.map((e) => e.y + e.h))) / 2;
  return { ...c.cover, elements: kept.map((e) => ({ ...e, y: e.y + down })) };
}
const nameOnCover = (c: Card) => plain(c.cover.elements.map((e) => (e.type === 'text' ? e.text : '')).join(' ')).includes(plain(c.title));

// The home page: every published lesson, as a card with its cover on it (lib/canvas/cover.ts, made in the editor).
// A card opens the lesson's start page (app/start). (Was: the blue catfish lesson's start page; that's now /start.)
// initial: the lessons the page came with (app/page.tsx); null: it asks for them itself
export default function Presentations({ initial }: { initial: Card[] | null }) {
  const router = useRouter();
  const [cards, setCards] = useState<Card[] | null>(initial);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => {
    setFailed(false);
    fetch('/api/lessons').then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d) => setCards(Array.isArray(d.lessons) ? d.lessons : []))
      .catch(() => setFailed(true));
  }, []);
  useEffect(() => {
    // (an old link to a lesson, /?lesson=<id>: its start page, as before)
    const lesson = new URLSearchParams(window.location.search).get('lesson');
    if (lesson && /^[a-z0-9][a-z0-9-]{0,60}$/.test(lesson)) { router.replace(`/start?lesson=${encodeURIComponent(lesson)}`); return; }
    if (!initial) load();
  }, [load, router, initial]);

  // Search and filters: by words (name, line, subject, teacher), subject and age group, all in the page
  const [q, setQ] = useState('');
  const [subject, setSubject] = useState('');
  const [age, setAge] = useState('');
  const subjects = useMemo(() => [...new Set((cards ?? []).map((c) => c.subject.trim().toLowerCase()).filter(Boolean))].sort(), [cards]);
  const shown = useMemo(() => (cards ?? []).filter((c) => {
    if (subject && c.subject.trim().toLowerCase() !== subject) return false;
    if (age) {
      const [, lo, hi] = AGE_FILTERS.find(([n]) => n === age) ?? ['', 0, 99];
      const [a, b] = agesOf(c.ages);
      if (b < lo || a > hi) return false;
    }
    const words = fold(q).split(/\s+/).filter(Boolean);
    const text = fold(`${c.title} ${c.pitch} ${c.subject} ${c.teacher}`);
    return words.every((w) => text.includes(w));
  }), [cards, q, subject, age]);
  const filtering = !!(q.trim() || subject || age);
  const chip = (on: boolean) => `rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${on ? 'bg-cyan-400 text-slate-900' : 'bg-white/10 text-slate-200 hover:bg-white/15'}`;

  // (about a quarter of the width each on a wide screen; two, then one, on smaller ones)
  const cardWidth = 'w-full sm:w-[calc(50%-0.75rem)] lg:w-[calc(33.333%-1rem)] xl:w-[calc(25%-1.125rem)]';
  return (
    <main className="min-h-screen flex flex-col bg-gradient-to-br from-sky-950 via-slate-900 to-cyan-950 text-white">
      <header className="px-6 pt-16 pb-12 md:pt-20 md:pb-14 text-center">
        <h1 className="inline-block text-5xl md:text-7xl font-extrabold tracking-tight text-white" data-home-title>
          Presentations
          <span aria-hidden className="block mx-auto mt-3 h-1.5 w-2/5 rounded-full bg-gradient-to-r from-cyan-300 to-sky-400" />
        </h1>
        <p className="mt-5 text-lg text-slate-300">Short lessons with a teacher who talks you through, and answers your questions.</p>
      </header>

      <section className="flex-1 w-full max-w-[1680px] mx-auto px-4 sm:px-8 pb-16" aria-label="Presentations">
        {failed ? (
          <div className="text-center text-slate-300">
            <p>The presentations couldn’t be loaded.</p>
            <button onClick={load} className="mt-3 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 font-semibold">Try again</button>
          </div>
        ) : !cards ? (
          <div className="flex flex-wrap justify-center gap-6" aria-label="Loading">
            {[0, 1, 2].map((i) => (
              <div key={i} className={`${cardWidth} rounded-3xl bg-white/[0.05] ring-1 ring-white/10 overflow-hidden`}>
                <div className="aspect-video bg-white/[0.06] animate-pulse" />
                <div className="p-5 flex flex-col gap-2"><div className="h-6 w-2/3 rounded bg-white/10 animate-pulse" /><div className="h-4 w-full rounded bg-white/[0.07] animate-pulse" /></div>
              </div>
            ))}
          </div>
        ) : !cards.length ? (
          <p className="text-center text-slate-300">Nothing is published yet.</p>
        ) : (
          <>
          {/* Search and filters */}
          <div className="mb-8 flex flex-col items-center gap-3" data-filters>
            <label className="relative w-full max-w-xl">
              <span className="sr-only">Search the presentations</span>
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden><Icon name="search" /></span>
              <input type="search" value={q} onChange={(e) => setQ(e.target.value.slice(0, 80))} placeholder="Search by topic, subject or teacher"
                className="w-full rounded-full bg-white/10 border border-white/15 pl-11 pr-4 py-3 text-base text-white placeholder:text-slate-400 outline-none focus:border-cyan-300 focus:bg-white/[0.13]" data-search />
            </label>
            <div className="flex flex-wrap justify-center gap-2" role="group" aria-label="Subject">
              <button className={chip(!subject)} aria-pressed={!subject} onClick={() => setSubject('')}>All subjects</button>
              {subjects.map((sb) => <button key={sb} className={`${chip(subject === sb)} capitalize`} aria-pressed={subject === sb} onClick={() => setSubject(subject === sb ? '' : sb)}>{sb}</button>)}
            </div>
            <div className="flex flex-wrap justify-center gap-2" role="group" aria-label="Ages">
              <button className={chip(!age)} aria-pressed={!age} onClick={() => setAge('')}>All ages</button>
              {AGE_FILTERS.map(([n, lo, hi]) => <button key={n} className={chip(age === n)} aria-pressed={age === n} onClick={() => setAge(age === n ? '' : n)}>{n} <span className="opacity-70">{hi >= 99 ? `${lo}+` : `${lo}–${hi}`}</span></button>)}
            </div>
            {filtering && <p className="text-sm text-slate-400" role="status">{shown.length === 1 ? '1 presentation' : `${shown.length} presentations`}</p>}
          </div>
          {!shown.length ? (
            <div className="text-center text-slate-300">
              <p>No presentation matches that.</p>
              <button onClick={() => { setQ(''); setSubject(''); setAge(''); }} className="mt-3 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 font-semibold">Show them all</button>
            </div>
          ) : (
          <ul className="flex flex-wrap justify-center gap-6" data-presentations>
            {shown.map((c) => (
              <li key={c.id} className={cardWidth}>
                <Link href={c.id === 'blue-catfish' ? '/start' : `/start?lesson=${encodeURIComponent(c.id)}`} data-card={c.id}
                  className="group h-full flex flex-col rounded-3xl overflow-hidden bg-white/[0.06] ring-1 ring-white/10 shadow-[0_12px_40px_rgba(2,6,23,0.45)] transition duration-200 hover:-translate-y-1 hover:ring-cyan-300/60 hover:bg-white/[0.09] hover:shadow-[0_20px_60px_rgba(8,145,178,0.25)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300">
                  {/* the lesson's cover, as made in the editor (cardCover) */}
                  <div className="pointer-events-none border-b border-white/10 [&_*]:![animation:none]" aria-hidden>
                    <SlideCanvas slide={cardCover(c)} width="100%" shadow={false} />
                  </div>
                  <div className="flex-1 flex flex-col gap-2 p-5">
                    {/* (on the cover: here for screen readers, or when an edited cover doesn't have it) */}
                    <h2 className={nameOnCover(c) ? 'sr-only' : 'text-xl md:text-2xl font-bold leading-tight'}>{c.title}</h2>
                    {c.pitch && <p className="text-[15px] text-slate-200 leading-snug line-clamp-4">{c.pitch}</p>}
                    <div className="mt-auto pt-3 flex flex-wrap items-center gap-1.5 text-xs text-slate-300">
                      {c.subject && <span className="rounded-full bg-white/10 px-2.5 py-1 capitalize">{c.subject}</span>}
                      <span className="rounded-full bg-white/10 px-2.5 py-1">Ages {c.ages}</span>
                      <span className="rounded-full bg-white/10 px-2.5 py-1">{c.teacher}</span>
                      <span className="ml-auto font-semibold text-cyan-300 group-hover:text-cyan-200 transition-colors">Open <Icon name="chevron-right" size={12} /></span>
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          )}
          </>
        )}
      </section>

      {/* For the editors: the editor asks for the password (lib/editorAuth.ts) */}
      <footer className="pb-5 flex items-center justify-center gap-4 text-xs">
        <Link href="/slideEditor" className="text-slate-400 hover:text-white underline">Admin</Link>
      </footer>
    </main>
  );
}
