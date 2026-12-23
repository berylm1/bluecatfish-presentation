'use client';

import { memo, useEffect, useMemo, useRef, useState } from 'react';
import type { Deck } from '@/lib/canvas/types';
import { deckAbout, deckSections, factSlide, findCrossSectionRepeats } from '@/lib/lessonOverlap';
import type { RepeatSuggestion } from '@/lib/canvas/repeats';
import { changedSinceRepeats, lessonBasis, repeatKey, repeatSlides } from '@/lib/canvas/checks';

/*
 * "Check for repeats" in the editor's side panel:
 *   - at once (free): shown text that looks the same in two topics (the
 *     word match /lessonReview uses)
 *   - with the AI: everything the lesson says or shows that repeats an
 *     earlier slide, each with a rewrite to Accept (an undoable edit, then
 *     yours: the AI won't rewrite it) or Skip. Usually only the slides changed
 *     since the last check (against the whole lesson); the whole lesson when
 *     there's no record of the last one, or on request
 * Works on the lesson as it is in the editor, unsaved changes too.
 */

const when = (iso: string) => { const t = Date.parse(iso); return Number.isFinite(t) ? new Date(t).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'before'; };

const btn = 'px-2.5 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-xs disabled:opacity-40';

function RepeatsPanel({ deck, active, runSignal = 0, onAccept, onGoTo, onChecked, onSkip }: {
  deck: Deck;
  /** The AI check ran on the lesson as it was (kept with the lesson: deck.checks.repeats) */
  onChecked?: (from: string, found: number, slides: Record<string, string>) => void;
  /** A suggestion was skipped: it isn't suggested again while that part stays the same */
  onSkip?: (key: string) => void;
  /** Changes when something else (Publish) asks for the AI check */
  runSignal?: number;
  /** The panel is showing (it stays mounted to keep its results; the free check only runs while it shows) */
  active: boolean;
  /** Apply a suggestion; false when that part has changed since the check */
  onAccept: (s: RepeatSuggestion) => boolean;
  onGoTo: (slideIndex: number, elId?: string) => void;
}) {
  const [state, setState] = useState<{ busy: boolean; whole?: boolean; error?: string; list?: RepeatSuggestion[]; at?: number; partial?: number; hidden?: number }>({ busy: false });
  const [done, setDone] = useState<Record<number, 'accepted' | 'skipped' | 'changed'>>({});

  // The free word match: updates as you edit, while the panel shows (it compares every pair of lines:
  // not on every keystroke while you're working in another tab)
  const quick = useMemo(() => (active ? findCrossSectionRepeats(deckSections(deck), deckAbout(deck)) : []), [deck, active]);

  const skipped = useMemo(() => new Set(deck.checks?.repeatSkips ?? []), [deck.checks?.repeatSkips]);
  const last = deck.checks?.repeats;
  const unchanged = !!last && active && last.from === lessonBasis(deck);
  // the slides changed since the last check (null: no record of it, so the whole lesson)
  const changed = useMemo(() => (active ? changedSinceRepeats(deck) : null), [deck, active]);

  const check = async (whole = false) => {
    const was = whole ? null : changedSinceRepeats(deck);
    // (nothing changed since the last check: the button reads the whole lesson again)
    const only = was?.length ? was : null;
    setState({ busy: true, whole: !only });
    setDone({});
    const from = lessonBasis(deck);
    const slides = repeatSlides(deck);
    try {
      const res = await fetch('/api/editor/repeats', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ deck, ...(only ? { changed: only } : {}) }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || `The check failed (${res.status})`);
      // ones skipped before (and still about the same words) aren't suggested again
      const all: RepeatSuggestion[] = d.suggestions ?? [];
      const list = all.filter((x) => !skipped.has(repeatKey(x.slideId, x.elId, x.beforeSay)));
      setState({ busy: false, list, at: Date.now(), partial: d.partial, hidden: all.length - list.length });
      onChecked?.(from, list.length, slides);
    } catch (e) {
      setState({ busy: false, error: e instanceof Error ? e.message : String(e) });
    }
  };

  // Publish's "check with the AI first"
  const checkRef = useRef(check);
  checkRef.current = check;
  const busyRef = useRef(false);
  busyRef.current = state.busy;
  useEffect(() => { if (runSignal > 0 && !busyRef.current) checkRef.current(); }, [runSignal]);   // (not twice at once)

  const open = state.list?.filter((_, i) => !done[i]).length ?? 0;

  return (
    <div className="flex flex-col gap-4 text-sm">
      <div>
        <h3 className="font-bold text-slate-900">Check for repeats</h3>
        <p className="text-xs text-slate-500 mt-1">Finds where the lesson says or shows the same thing twice. The first time stays; you choose what to do with the later ones.</p>
      </div>

      <section>
        <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
          Same words on screen {quick.length ? <span className="text-red-600">({quick.length})</span> : <span className="text-green-700">(none)</span>}
        </h4>
        {quick.length > 0 && (
          <ul className="flex flex-col gap-1.5">
            {quick.map((r, k) => (
              <li key={k} className="rounded-md border border-red-200 bg-red-50 px-2 py-1.5 text-xs">
                <button className="underline" onClick={() => onGoTo(factSlide(deck, r.a))}>Slide {factSlide(deck, r.a) + 1}</button> “{r.a.text}” ↔{' '}
                <button className="underline" onClick={() => onGoTo(factSlide(deck, r.b))}>Slide {factSlide(deck, r.b) + 1}</button> “{r.b.text}”
                <span className="text-slate-500"> — {r.why}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="border-t border-slate-200 pt-3">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">Everything, with the AI</h4>
        <button className="w-full px-3 py-2 rounded-md bg-slate-900 hover:bg-slate-700 text-white font-semibold disabled:opacity-50" onClick={() => check()} disabled={state.busy}>
          {state.busy ? (state.whole ? 'Reading the whole lesson…' : 'Checking what changed…')
            : changed?.length ? `Check what changed (${changed.length} slide${changed.length === 1 ? '' : 's'})` : 'Check the whole lesson'}
        </button>
        <p className="text-xs text-slate-500 mt-1">
          {changed?.length ? 'Compares the slides changed since the last check with the whole lesson. ' : ''}Reads what&apos;s shown and what&apos;s said (not the hands-on boxes). Takes up to a minute.
          {!!changed?.length && <> <button className="underline" onClick={() => check(true)} disabled={state.busy}>Check the whole lesson instead</button></>}
        </p>
        {state.error && <p className="mt-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-2 py-1.5">{state.error}</p>}
        {state.list && (
          <p className="mt-2 text-xs text-slate-600" role="status">
            {state.list.length === 0 ? '✓ No repeats found.' : `${state.list.length} repeat${state.list.length === 1 ? '' : 's'} found${open < state.list.length ? `, ${open} left` : ''}.`}
          </p>
        )}
        {!state.list && !state.busy && last && (
          <p className="mt-2 text-xs" role="status">
            {unchanged
              ? <span className="text-emerald-700">✓ Checked {when(last.at)}{last.found ? `: ${last.found} found then` : ', none found'}. Nothing has changed since.</span>
              : <span className="text-amber-800">Last checked {when(last.at)}; the lesson has changed since.</span>}
          </p>
        )}
        {state.hidden ? <p className="mt-1 text-xs text-slate-500">{state.hidden} you skipped before {state.hidden === 1 ? 'isn’t' : 'aren’t'} shown again.</p> : null}
        {state.partial && <p className="mt-1 text-xs text-amber-800">The lesson is long: only slides 1–{state.partial} were read this time.</p>}
        <ul className="flex flex-col gap-2 mt-2">
          {state.list?.map((s, i) => (
            <li key={i} className={`rounded-md border px-2.5 py-2 ${done[i] ? 'border-slate-200 bg-slate-50 opacity-60' : 'border-amber-200 bg-amber-50'}`}>
              <div className="flex items-center justify-between gap-2">
                <button className="text-xs font-semibold underline" onClick={() => onGoTo(s.slideIndex, s.elId)} title="Show this box">Slide {s.slideIndex + 1}{s.box ? ` · box ${s.box}` : ''}</button>
                {done[i] && <span className="text-xs text-slate-500">{done[i] === 'accepted' ? '✓ Accepted' : done[i] === 'skipped' ? 'Skipped' : 'Changed since the check: not applied'}</span>}
              </div>
              {/* (what's changed: this box; why: where it was said first) */}
              <p className="text-xs text-amber-900 mt-0.5">{s.box ? <b>Box {s.box}: </b> : null}{s.why}</p>
              {s.text && (
                <p className="text-xs mt-1"><span className="text-slate-500">Shown:</span> <s className="text-slate-500">{s.beforeText}</s> → <b>{s.text}</b></p>
              )}
              {s.say && (
                <div className="text-xs mt-1 flex flex-col gap-0.5">
                  <span className="text-slate-500">Said now:</span> <span className="text-slate-500 line-through decoration-slate-400">{s.beforeSay}</span>
                  <span className="text-slate-500 mt-0.5">Suggested:</span> <span className="text-slate-900">{s.say}</span>
                </div>
              )}
              {!done[i] && (
                <div className="flex gap-1.5 mt-2">
                  <button className={`${btn} border-slate-400 text-slate-900`} onClick={() => {
                    // (not inside the state updater: React may run that twice, which made two undo steps)
                    const ok = onAccept(s);
                    setDone((d) => ({ ...d, [i]: ok ? 'accepted' : 'changed' }));
                  }}>Accept</button>
                  <button className={btn} onClick={() => { onSkip?.(repeatKey(s.slideId, s.elId, s.beforeSay)); setDone((d) => ({ ...d, [i]: 'skipped' })); }}>Skip</button>
                </div>
              )}
            </li>
          ))}
        </ul>
        {state.list && state.list.length > 0 && <p className="text-xs text-slate-500 mt-2">Accepted changes are your edits: Ctrl+Z undoes them, and their audio is remade when you save.</p>}
      </section>
    </div>
  );
}

// (hidden, it's kept for its results: drawn again only for a new lesson state or something asked of it, not at each key typed)
export default memo(RepeatsPanel, (a, b) => !a.active && !b.active && a.deck === b.deck && a.runSignal === b.runSignal);
