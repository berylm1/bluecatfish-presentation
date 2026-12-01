'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import SlideCanvas from '@/components/canvas/SlideCanvas';
import Icon from '@/components/Icon';
import type { Slide } from '@/lib/canvas/types';

/** A published lesson, as the Presentations page shows it (app/api/lessons) */
type Card = { id: string; title: string; pitch: string; subject: string; ages: string; teacher: string; slides: number; cover: Slide };

// The home page: every published lesson, as a card with its cover on it (lib/canvas/cover.ts, made in the editor).
// A card opens the lesson's start page (app/start). (Was: the blue catfish lesson's start page; that's now /start.)
export default function Presentations() {
  const router = useRouter();
  const [cards, setCards] = useState<Card[] | null>(null);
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
    load();
  }, [load, router]);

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
          <ul className="flex flex-wrap justify-center gap-6" data-presentations>
            {cards.map((c) => (
              <li key={c.id} className={cardWidth}>
                <Link href={c.id === 'blue-catfish' ? '/start' : `/start?lesson=${encodeURIComponent(c.id)}`} data-card={c.id}
                  className="group h-full flex flex-col rounded-3xl overflow-hidden bg-white/[0.06] ring-1 ring-white/10 shadow-[0_12px_40px_rgba(2,6,23,0.45)] transition duration-200 hover:-translate-y-1 hover:ring-cyan-300/60 hover:bg-white/[0.09] hover:shadow-[0_20px_60px_rgba(8,145,178,0.25)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300">
                  {/* the lesson's cover, as made in the editor */}
                  <div className="pointer-events-none border-b border-white/10 [&_*]:![animation:none]" aria-hidden>
                    <SlideCanvas slide={c.cover} width="100%" shadow={false} />
                  </div>
                  <div className="flex-1 flex flex-col gap-2 p-5">
                    <h2 className="text-xl md:text-2xl font-bold leading-tight">{c.title}</h2>
                    {c.pitch && <p className="text-sm text-slate-300 leading-snug line-clamp-2">{c.pitch}</p>}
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
      </section>

      {/* For the editors: the editor asks for the password (lib/editorAuth.ts) */}
      <footer className="pb-5 flex items-center justify-center gap-4 text-xs">
        <Link href="/slideEditor" className="text-slate-400 hover:text-white underline">Admin</Link>
      </footer>
    </main>
  );
}
