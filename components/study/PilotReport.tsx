'use client';

/**
 * A study's pilot report, a part of its results page (components/study/StudyResultsView; was its own page,
 * /studyResults/report). Live by default (everyone so far); "Save snapshot" keeps it as it is now under a name
 * ("After 5 people"), shown as cards to open again or compare two side by side; "Print / PDF" prints the report alone
 * (the rest of the page is hidden in print).
 */

import { useCallback, useEffect, useState } from 'react';
import Icon from '@/components/Icon';
import { btn, primary } from '@/components/editor/ui';
import ReportView from '@/components/study/ReportView';
import type { Report } from '@/lib/study/report';
import { STUDIES, type StudyId } from '@/lib/study/content';

type Snap = { id: number; name: string; created_at: string; created_by: string | null; people: number | null };
type Shown = { key: string; title: string; report: Report };
const when = (iso: string) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export default function PilotReport({ which, tests }: { which: StudyId; /** Test runs too (the page's own tick) */ tests: boolean }) {
  const S = STUDIES[which];
  const q = (more: string) => { const p = [which === 2 ? 'study=2' : '', more].filter(Boolean).join('&'); return p ? `?${p}` : ''; };
  const [live, setLive] = useState<Report | null>(null);
  const [snaps, setSnaps] = useState<Snap[]>([]);
  const [snapsMissing, setSnapsMissing] = useState(false);
  const [loaded, setLoaded] = useState<Record<string, Report>>({});   // snapshots opened so far, by id
  const [picked, setPicked] = useState<string[]>(['live']);          // what's shown: one, or two to compare
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/study/results/report${q(tests ? 'tests=1' : '')}`);
      const d = await r.json();
      if (!r.ok) { setError(d.error ?? `Error ${r.status}`); return; }
      setLive(d.report); setSnaps(d.snapshots ?? []); setSnapsMissing(!!d.snapshotsMissing); setError(null);
    } catch (e) {
      setError(String(e));
    }
  }, [tests, which]);
  useEffect(() => { load(); }, [load]);

  // a snapshot's report, fetched the first time it's opened
  useEffect(() => {
    for (const key of picked) {
      if (key === 'live' || loaded[key]) continue;
      fetch(`/api/study/results/report${q(`snapshot=${key}`)}`).then((r) => r.json()).then((d) => {
        if (d.snapshot?.report) setLoaded((m) => ({ ...m, [key]: d.snapshot.report }));
        else setError(d.error ?? 'Could not open that snapshot');
      }).catch((e) => setError(String(e)));
    }
  }, [picked, loaded]);

  const open = (key: string) => setPicked([key]);
  const toggleCompare = (key: string) => setPicked((p) => (p.includes(key) ? (p.length > 1 ? p.filter((k) => k !== key) : p) : [...p.slice(-1), key]));

  const save = async () => {
    const name = window.prompt('Name this snapshot (e.g. “After 5 people”)', `After ${live?.people ?? 0} people`);
    if (!name?.trim()) return;
    setBusy(true);
    try {
      const r = await fetch('/api/study/results/report', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, tests, study: which }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) setError(d.error ?? `Error ${r.status}`);
      else await load();
    } finally {
      setBusy(false);
    }
  };
  const remove = async (s: Snap) => {
    if (!window.confirm(`Delete the snapshot “${s.name}”? This can't be undone.`)) return;
    const r = await fetch('/api/study/results/report', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: s.id }) });
    if (!r.ok) setError((await r.json().catch(() => ({}))).error ?? `Error ${r.status}`);
    setPicked((p) => (p.filter((k) => k !== String(s.id)).length ? p.filter((k) => k !== String(s.id)) : ['live']));
    load();
  };

  const shown: Shown[] = picked.flatMap((key) => {
    if (key === 'live') return live ? [{ key, title: 'Now (live)', report: live }] : [];
    const s = snaps.find((x) => String(x.id) === key);
    return loaded[key] && s ? [{ key, title: `${s.name} · ${when(s.created_at)}`, report: loaded[key] }] : [];
  });

  const card = (key: string, title: string, sub: string, snap?: Snap) => {
    const on = picked.includes(key);
    return (
      <li key={key} className={`rounded-xl border bg-white pl-3.5 pr-2 py-2 flex items-start gap-1 ${on ? 'border-cyan-700 ring-2 ring-cyan-700' : 'border-slate-300 hover:border-slate-500'}`}>
        <span className="flex flex-col gap-1">
          <button onClick={() => open(key)} aria-pressed={on} className="text-left">
            <span className="block font-bold text-sm">{title}</span>
            <span className="block text-xs text-slate-600">{sub}</span>
          </button>
          {snaps.length > 0 && <label className="flex items-center gap-1.5 text-xs cursor-pointer w-fit"><input type="checkbox" checked={on && picked.length > 1} onChange={() => toggleCompare(key)} className="w-4 h-4 accent-cyan-700" /> Compare</label>}
        </span>
        {snap && <button onClick={() => remove(snap)} aria-label={`Delete ${snap.name}`} title="Delete this snapshot" className="w-7 h-7 rounded-md text-slate-600 hover:bg-red-100 hover:text-red-800 flex items-center justify-center"><Icon name="trash" size={14} /></button>}
      </li>
    );
  };

  return (
    <section id="pilot-report" aria-labelledby="pilot-title" className="flex flex-col gap-5" data-pilot-report>
      <header className="flex flex-wrap items-center gap-3">
        <div className="flex-1 min-w-72">
          <h2 id="pilot-title" className="text-xl font-bold">Pilot report<span className="hidden print:inline">: {S.name}</span></h2>
          <p className="text-sm text-slate-600 print:hidden">Where people stop, how long it takes, and what they said. Save it after a few people to compare later.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <button onClick={save} disabled={busy || !live || snapsMissing} title={snapsMissing ? 'Run setup file 016 first' : 'Keep the report as it is now, under a name'} className={btn}>{busy ? 'Saving…' : 'Save as it is now'}</button>
          <button onClick={() => window.print()} title="Prints the report alone" className={primary}>Print or save as PDF</button>
        </div>
      </header>
      {error && <p className="rounded-lg bg-red-100 text-red-900 px-4 py-3 text-sm print:hidden">{error}</p>}
      {snapsMissing && <p className="rounded-lg bg-amber-100 text-amber-900 px-4 py-2 text-sm print:hidden">To save snapshots, run setup file 016 (supabase/migrations/016_study_reports.sql) in Supabase.</p>}

      {snaps.length > 0 && (
        <nav aria-label="Pilot reports" className="print:hidden">
          <ul className="flex flex-wrap gap-3">
            {card('live', 'Now', live ? `${live.people} ${live.people === 1 ? 'person' : 'people'} so far` : 'Loading…')}
            {snaps.map((s) => card(String(s.id), s.name, `${when(s.created_at)}, ${s.people ?? '?'} ${s.people === 1 ? 'person' : 'people'}${s.created_by ? `, ${s.created_by}` : ''}`, s))}
          </ul>
        </nav>
      )}

      {shown.length === 0 ? <p className="text-slate-600">Loading…</p> : (
        <div className={`grid gap-5 items-start ${shown.length > 1 ? 'lg:grid-cols-2' : ''}`}>
          {shown.map((s) => (
            <div key={s.key} className="flex flex-col gap-3 min-w-0">
              {(shown.length > 1 || s.key !== 'live') && <h3 className="text-lg font-bold">{s.title}</h3>}
              <ReportView report={s.report} compact={shown.length > 1} names={S.names} />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
