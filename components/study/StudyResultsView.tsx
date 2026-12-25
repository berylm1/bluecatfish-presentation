'use client';

/**
 * A study's page (app/studyResults: 1, static vs adaptive; app/studyResults/classmates: 2, the classmates study; editors
 * only: lib/editorAuth.ts), a part at a time (was: all of it down one long page):
 *   Results       the two groups side by side, confusion through the lesson, Quiz 2 by idea
 *   People        where they are, and everyone's row; click one for everything about them
 *   Get ready     the lesson version it plays, and what's left to do before it starts
 *   The two groups (study 1)  how they differ, and what keeps it fair
 *   Pilot report  components/study/PilotReport; printing the page prints it alone, from any part
 * The part is in the address (#people), so it can be linked to and a refresh stays on it. The whole thing as a
 * spreadsheet: /api/study/results?format=csv (one person per row, every answer in its own column).
 */

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Icon from '@/components/Icon';
import ConfusionGraph, { type Curve } from '@/components/study/ConfusionGraph';
import { GROUP_COLORS } from '@/components/study/groupColors';
import StudyVersionPicker from '@/components/study/StudyVersionPicker';
import StudyChecklist from '@/components/study/StudyChecklist';
import StudyTabs from '@/components/study/StudyTabs';
import PilotReport from '@/components/study/PilotReport';
import { btn, primary, segment, segments, small } from '@/components/editor/ui';
import { compare, FEWEST, peopleNeeded } from '@/lib/study/compare';
import { POST_QUIZ, PRE_QUIZ, STUDIES, type StudyId } from '@/lib/study/content';
import { REPORT_STEPS } from '@/lib/study/report';

type Summary = {
  group: string | null; people: number; finished: number;
  pre: number | null; postSame: number | null; gain: number | null; normGain?: number | null; post: number | null;
  lessonMinutes: number | null; questions: number | null; engaged: number | null; ueq: number | null;
};
type Row = Record<string, unknown>;
type Data = { summary: Summary[]; steps: Record<string, number>; rows: Row[]; ideas?: { name: string; slide: number; questions: number; groups: Record<string, { right: number; of: number }> }[]; confusion?: { topics: string[]; curves: Curve[] } };
type Part = 'results' | 'people' | 'ready' | 'groups' | 'pilot-report';

const NOT_STARTED = 'Not in a group yet';
const show = (v: unknown) => (v == null || v === '' ? '–' : String(v));
const stepName = (id: unknown) => REPORT_STEPS.find((s) => s.id === id)?.label ?? show(id);
const card = 'rounded-xl bg-white border border-slate-300 p-5';
const choices = (qs: { kind: string }[]) => qs.filter((q) => q.kind === 'choice').length;
const PRE = choices(PRE_QUIZ), POST = choices(POST_QUIZ);

/** What's compared, in the order it's worth reading. from–to: the bars' scale (no `to`: as long as the longest of the two) */
const MEASURES: { title: string; rows: { key: keyof Summary; name: string; more?: string; from?: number; to?: number }[] }[] = [
  { title: 'What they learned', rows: [
    { key: 'pre', name: 'Quiz 1, before the lesson', more: `right answers, of ${PRE}`, from: 0, to: PRE },
    { key: 'postSame', name: 'The same questions after', more: `right answers, of ${PRE}`, from: 0, to: PRE },
    { key: 'gain', name: 'Gain on those questions', more: 'after, minus before', from: 0, to: PRE },
    { key: 'normGain', name: 'Normalized gain', more: 'the share of what they could still learn that they did, 0 to 1 (people with everything right before are left out)', from: 0, to: 1 },
    { key: 'post', name: 'All of Quiz 2', more: `right answers, of ${POST}`, from: 0, to: POST },
  ] },
  { title: 'In the lesson', rows: [
    { key: 'lessonMinutes', name: 'Time in the lesson', more: 'minutes', from: 0 },
    { key: 'questions', name: 'Questions asked', more: 'per person', from: 0 },
  ] },
  { title: 'What they thought of it', rows: [
    { key: 'engaged', name: '“The lecture kept me engaged”', more: '1 not at all, 5 very much', from: 1, to: 5 },
    { key: 'ueq', name: 'How it was to use (UEQ-S)', more: '−3 bad, +3 good', from: -3, to: 3 },
  ] },
];

/** children: study 1's "The two groups" */
export default function StudyResultsView({ which, children }: { which: StudyId; children?: React.ReactNode }) {
  const S = STUDIES[which];
  const groupName = (g: unknown) => (g == null ? NOT_STARTED : S.names[String(g)] ?? String(g));
  const colorOf = (g: unknown) => GROUP_COLORS[S.groups.indexOf(String(g))] ?? '#94a3b8';
  const q = (more: string) => { const p = [which === 2 ? 'study=2' : '', more].filter(Boolean).join('&'); return p ? `?${p}` : ''; };
  const [part, setPart] = useState<Part>('results');
  const [tests, setTests] = useState(false);
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [person, setPerson] = useState<string | null>(null);   // whose row is open
  const [readyKey, setReadyKey] = useState(0);   // bumped when the study's lesson version changes: the checklist checks again
  const [left, setLeft] = useState<number | null>(null);   // what's still to do before the study

  const parts: { id: Part; name: string; count?: string; tell?: boolean }[] = [
    { id: 'results', name: 'Results' },
    { id: 'people', name: 'People', count: data ? String(data.rows.length) : undefined },
    { id: 'ready', name: 'Get ready', count: left ? `${left} to do` : left === 0 ? 'done' : undefined, tell: !!left },
    ...(children ? [{ id: 'groups' as const, name: 'The two groups' }] : []),
    { id: 'pilot-report', name: 'Pilot report' },
  ];
  useEffect(() => {
    const go = () => { const h = window.location.hash.slice(1) as Part; setPart(['people', 'ready', 'pilot-report', ...(children ? ['groups'] : [])].includes(h) ? h : 'results'); };
    go();
    window.addEventListener('hashchange', go);
    return () => window.removeEventListener('hashchange', go);
  }, []);
  // (replaceState: no jump down the page to the part's id)
  const open = (id: Part) => { setPart(id); window.history.replaceState(null, '', id === 'results' ? window.location.pathname + window.location.search : `#${id}`); };

  useEffect(() => {
    let live = true;
    const load = () => fetch(`/api/study/results${q(tests ? 'tests=1' : '')}`).then(async (r) => {
      const d = await r.json();
      if (!live) return;
      if (!r.ok) setError(d.error ?? `Error ${r.status}`);
      else { setData(d); setError(null); }
    }).catch((e) => live && setError(String(e)));
    load();
    const t = setInterval(load, 30000);
    return () => { live = false; clearInterval(t); };
  }, [tests]);

  // The interview's notes for one person (app/api/study/results/notes)
  const editNotes = async (id: string, code: string, now: string) => {
    const notes = window.prompt(`Interview notes${code ? ` for ${code}` : ''}:`, now);
    if (notes === null || notes === now) return;
    const r = await fetch('/api/study/results/notes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, notes, study: which }) });
    if (!r.ok) { setError((await r.json().catch(() => ({}))).error ?? `Error ${r.status}`); return; }
    setData((d) => d && { ...d, rows: d.rows.map((x) => (x.id === id ? { ...x, interview_notes: notes.trim() || null } : x)) });
  };

  const groups = (data?.summary ?? []).filter((s) => s.group);
  const finished = groups.reduce((n, g) => n + g.finished, 0);
  const waiting = data ? data.summary.find((s) => !s.group)?.people ?? 0 : 0;
  const graph = (who: string | null) => <ConfusionGraph groups={S.groups.map((g) => ({ group: g, name: S.names[g] }))} topics={data?.confusion?.topics ?? []} curves={data?.confusion?.curves ?? []} person={who} />;
  const Dot = ({ g }: { g: unknown }) => <span className="inline-block w-3 h-3 rounded-sm shrink-0" style={{ background: colorOf(g) }} aria-hidden />;
  /** One measure, both groups: a bar each, one over the other so they're compared at a glance. from: where the bars start */
  const pair = (values: { g: string; v: number | null; text: string; more?: string }[], lo: number, hi: number, from = lo) => {
    const x = (v: number) => (hi <= lo ? 0 : Math.max(0, Math.min(100, ((v - lo) / (hi - lo)) * 100)));
    return (
      <div className="flex flex-col gap-1.5">
        {values.map(({ g, v, text, more }) => (
          <div key={g} className="flex items-center gap-3" title={more}>
            <span className={`shrink-0 text-xs text-slate-600 ${which === 2 ? 'w-28' : 'w-14'}`}>{S.names[g]}</span>
            <span className="relative flex-1 h-3 rounded bg-slate-100 overflow-hidden" aria-hidden>
              {v !== null && <span className="absolute inset-y-0 rounded-sm" style={{ left: `${Math.min(x(v), x(from))}%`, width: `${Math.abs(x(v) - x(from))}%`, background: colorOf(g) }} />}
              {from > lo && <span className="absolute inset-y-0 w-px bg-slate-500" style={{ left: `${x(from)}%` }} />}
            </span>
            <b className="w-12 shrink-0 text-base leading-none tabular-nums">{text}</b>
            {more !== undefined && <span className="w-16 shrink-0 text-xs text-slate-600 tabular-nums">{more}</span>}
          </div>
        ))}
      </div>
    );
  };
  // Each finished person's number, by group: for the sentence at the top, and the dots
  const [dots, setDots] = useState<'gain' | 'post_score'>('gain');
  const each = (key: string) => S.groups.map((g) => (data?.rows ?? []).filter((r) => r.finished && r.group === g).map((r) => r[key]).filter((v): v is number => typeof v === 'number'));
  // The People list: finding someone, and only those who finished or stopped
  const [who, setWho] = useState('');
  const [only, setOnly] = useState<'all' | 'finished' | 'not'>('all');
  const listed = (data?.rows ?? []).filter((r) => (only === 'all' || (only === 'finished') === !!r.finished) && `${r.code ?? ''} ${groupName(r.group)} ${r.interview_notes ?? ''}`.toLowerCase().includes(who.trim().toLowerCase())).reverse();
  const num = (v: number | null) => (v === null ? '–' : String(Math.round(v * 100) / 100).replace('-', '−'));

  return (
    <main className="min-h-screen bg-[#e9eef4] text-slate-900 print:bg-white" data-study={which}>
      <header className="bg-white border-b border-slate-300 print:hidden">
        <div className="max-w-[1200px] mx-auto px-6 pt-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
            <div className="flex-1 min-w-72">
              <h1 className="text-2xl font-bold">{S.name}</h1>
              <p className="text-sm text-slate-600 mt-0.5">{data ? <><b className="text-slate-900">{finished}</b> finished, of {data.rows.length} who started. </> : 'Getting the results… '}People take it at <b>{S.path}</b>.</p>
            </div>
            <StudyTabs current={which === 1 ? 'adaptive' : 'classmates'} />
          </div>
          <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
            <nav role="tablist" aria-label="Parts of this page" className="flex flex-wrap gap-1 flex-1">
              {parts.map((p) => (
                <button key={p.id} role="tab" aria-selected={part === p.id} onClick={() => open(p.id)} data-part={p.id}
                  className={`h-11 px-3.5 flex items-center gap-2 border-b-[3px] text-[15px] ${part === p.id ? 'border-cyan-700 font-bold text-slate-950' : 'border-transparent font-medium text-slate-700 hover:border-slate-400'}`}>
                  {p.name}{p.count && <span className={`px-1.5 py-0.5 rounded-md text-xs font-bold ${p.tell ? 'bg-amber-200 text-amber-950' : 'bg-slate-200 text-slate-800'}`}>{p.count}</span>}
                </button>
              ))}
            </nav>
            <div className="flex flex-wrap items-center gap-3 pb-2">
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={tests} onChange={(e) => setTests(e.target.checked)} className="w-4 h-4 accent-cyan-700" /> Include test runs</label>
              <Link href={`${S.path}?test=1`} className={btn} title="Take it yourself: marked as a test run, so it isn’t counted">Try it</Link>
              <a href={`/api/study/results${q(`format=csv${tests ? '&tests=1' : ''}`)}`} className={primary} title="One person per row, every answer in its own column">Download as a spreadsheet</a>
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-[1200px] mx-auto px-6 py-6 print:p-0 print:max-w-none">
        {error && <p className="mb-5 rounded-lg bg-red-100 text-red-900 px-4 py-3 print:hidden" role="alert">{error}</p>}

        <div className={part === 'results' ? 'flex flex-col gap-5 print:hidden' : 'hidden'} role="tabpanel" aria-label="Results">
          {!data ? !error && <p className="text-slate-600">Getting the results…</p> : (
            <>
              <section className={card} data-compare>
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <h2 className="text-lg font-bold flex-1">The two groups side by side</h2>
                  <p className="text-sm text-slate-600">Averages over the people who finished{finished < 10 ? ': still few, so take them lightly' : ''}</p>
                </div>
                <p className="mt-1 flex flex-wrap gap-x-6 gap-y-1">
                  {groups.map((g) => <span key={g.group} className="flex items-center gap-2 text-sm"><Dot g={g.group} /><b>{groupName(g.group)}</b> <span className="text-slate-600">{g.finished} of {g.people} finished</span></span>)}
                </p>
                <Verdict names={S.groups.map((g) => S.names[g])} gain={each('gain')} />
                {MEASURES.map((m) => (
                  <section key={m.title} className="mt-5">
                    <h3 className="text-sm font-bold text-[#134e5e]">{m.title}</h3>
                    <ul className="mt-1 divide-y divide-slate-200 border-t border-slate-200">
                      {m.rows.map((r) => {
                        const vs = groups.map((g) => (g[r.key] ?? null) as number | null);
                        const lo = Math.min(r.from ?? 0, ...vs.map((v) => v ?? 0)), hi = r.to ?? Math.max(0.1, ...vs.map((v) => v ?? 0));
                        return (
                          <li key={r.key} className="py-3 grid gap-x-8 gap-y-2 md:grid-cols-[19rem_1fr] items-center text-sm">
                            <span><span className="block font-semibold">{r.name}</span><span className="block text-xs text-slate-600 leading-snug">{r.more}</span></span>
                            {pair(groups.map((g, i) => ({ g: g.group!, v: vs[i], text: num(vs[i]) })), lo, hi, Math.max(lo, 0) === 0 ? 0 : lo)}
                          </li>
                        );
                      })}
                    </ul>
                    {m === MEASURES[0] && finished > 0 && (
                      <div className="pt-3 border-t border-slate-200" data-dots>
                        <div className="flex flex-wrap items-center gap-3">
                          <h4 className="flex-1 text-sm font-semibold">Everyone who finished <span className="font-normal text-slate-600">(each dot is a person, the line is the average)</span></h4>
                          <div className={segments} role="group" aria-label="What the dots show">
                            <button className={segment(dots === 'gain')} aria-pressed={dots === 'gain'} onClick={() => setDots('gain')}>Gain</button>
                            <button className={segment(dots === 'post_score')} aria-pressed={dots === 'post_score'} onClick={() => setDots('post_score')}>All of Quiz 2</button>
                          </div>
                        </div>
                        <Dots values={each(dots)} names={S.groups.map((g) => S.names[g])} from={dots === 'gain' ? Math.min(0, ...each('gain').flat()) : 0} to={dots === 'gain' ? PRE : POST} what={dots === 'gain' ? 'points gained on the repeated questions' : 'right answers in Quiz 2'} />
                      </div>
                    )}
                  </section>
                ))}
              </section>
              <section className={card}>
                <h2 className="text-lg font-bold">Confusion through the lesson</h2>
                <p className="text-sm text-slate-600 mb-3">From the lesson’s confusion meter, topic by topic: higher is more confused. One person’s own line is in People.</p>
                <div className="max-w-[900px]">{graph(null)}</div>
              </section>
              {(data.ideas?.length ?? 0) > 0 && (
                <section className={card} data-by-idea>
                  <h2 className="text-lg font-bold">Quiz 2, idea by idea</h2>
                  <p className="text-sm text-slate-600">Right answers on each idea’s questions, among the people who finished. The ideas are the editor’s Idea map.</p>
                  <ul className="mt-3 divide-y divide-slate-200 border-t border-slate-200">
                    {data.ideas!.map((i, n) => (
                      <li key={`${n}-${i.name}`} className="py-3 grid gap-x-8 gap-y-2 md:grid-cols-[19rem_1fr] items-center text-sm">
                        <span><span className="block font-semibold">{i.name}</span><span className="block text-xs text-slate-600">{[i.slide ? `Slide ${i.slide}` : '', i.questions > 1 ? `${i.questions} questions` : '1 question'].filter(Boolean).join(', ')}</span></span>
                        {pair(S.groups.map((g) => { const v = i.groups[g], p = v?.of ? Math.round((v.right / v.of) * 100) : null; return { g, v: p, text: p === null ? '–' : `${p}%`, more: v?.of ? `${v.right} of ${v.of}` : '' }; }), 0, 100)}
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </>
          )}
        </div>

        <div className={part === 'people' ? 'flex flex-col gap-5 print:hidden' : 'hidden'} role="tabpanel" aria-label="People">
          {data && (
            <>
              <section className={card} data-steps>
                <h2 className="text-lg font-bold">Where people are, or stopped</h2>
                <ol className="mt-3 flex flex-wrap items-stretch gap-2">
                  {REPORT_STEPS.map((s) => { const n = data.steps[s.id] ?? 0; return (
                    <li key={s.id} className={`flex-1 min-w-[104px] rounded-lg border px-3 py-2 ${n ? (s.id === 'done' ? 'bg-emerald-100 border-emerald-300' : 'bg-[#d5e6ef] border-[#8fb0be]') : 'bg-white border-slate-200'}`}>
                      <span className={`block text-xl font-bold tabular-nums ${n ? '' : 'text-slate-500'}`}>{n}</span><span className="block text-xs leading-tight text-slate-700">{s.label}</span>
                    </li>); })}
                </ol>
                {waiting > 0 && <p className="mt-2 text-sm text-slate-600">{waiting} {waiting === 1 ? 'isn’t' : 'aren’t'} in a group yet: they get one just before the lesson.</p>}
              </section>
              <section className={`${card} !p-0 overflow-hidden`} data-people>
                <div className="px-5 pt-4 pb-3 flex flex-wrap items-center gap-3">
                  <h2 className="flex-1 text-lg font-bold">Everyone <span className="font-normal text-sm text-slate-600">(newest first; click one for the rest)</span></h2>
                  {data.rows.length > 5 && <>
                    <input type="search" value={who} onChange={(e) => setWho(e.target.value)} placeholder="Code, group or notes" aria-label="Find a person" className="h-9 w-52 px-3 rounded-md border border-slate-400 text-sm" data-find-person />
                    <div className={segments} role="group" aria-label="Who to show">{([['all', 'All'], ['finished', 'Finished'], ['not', 'Not finished']] as const).map(([id, n]) => <button key={id} className={segment(only === id)} aria-pressed={only === id} onClick={() => setOnly(id)}>{n}</button>)}</div>
                  </>}
                </div>
                {!data.rows.length ? <p className="px-5 pb-5 text-slate-600">Nobody has started yet.</p> : (
                  <table className="w-full text-sm">
                    <thead><tr className="text-left text-slate-700 bg-slate-100 border-y border-slate-300">{['Who', 'Group', 'Where they are', 'Quiz 1', 'Quiz 2', 'Lesson', 'Notes'].map((h, i) => <th key={h} className={`py-2 pr-3 font-semibold ${i ? '' : 'pl-5'}`}>{h}</th>)}<th className="w-10"><span className="sr-only">More</span></th></tr></thead>
                    {listed.map((r) => {
                      const id = String(r.id), on = person === id;
                      const flip = () => setPerson(on ? null : id);
                      const facts: [string, string][] = [
                        ['Started', new Date(String(r.created_at)).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })], ['Age', show(r.about_age)],
                        ['Camera', r.camera_ok == null ? '–' : r.camera_ok ? 'On' : 'Off'], ['Questions asked', show(r.lesson_questions)],
                        ['Confusion at the end', r.confusion_end_level ? `${show(r.confusion_end_overall)} (${r.confusion_end_level})` : '–'], ['Topics they were confused in', show(r.confusion_topics_confused)],
                        ['Lesson version', show(r.lesson_version)], ['AI model', show(r.ai_model)],
                      ];
                      return (
                        <tbody key={id} className={`border-b border-slate-200 ${on ? 'bg-[#eef5f8]' : ''}`}>
                          <tr onClick={flip} className="cursor-pointer hover:bg-[#eef5f8]">
                            <td className="pl-5 pr-3 py-2.5 font-bold whitespace-nowrap">{show(r.code)}{r.is_test ? <span className="ml-2 px-1.5 py-0.5 rounded bg-slate-200 text-xs font-semibold">test</span> : null}</td>
                            <td className="pr-3"><span className="flex items-center gap-2">{r.group ? <Dot g={r.group} /> : null}{groupName(r.group)}</span></td>
                            <td className="pr-3">{r.step === 'done' ? <span className="inline-flex items-center gap-1.5"><Icon name="check-mark" size={13} className="text-emerald-800" /> Finished</span> : <span className="font-semibold text-amber-900">{stepName(r.step)}</span>}</td>
                            <td className="pr-3 tabular-nums">{r.pre_score == null ? '–' : `${r.pre_score} of ${PRE}`}</td>
                            <td className="pr-3 tabular-nums">{r.post_score == null ? '–' : `${r.post_score} of ${POST}`}</td>
                            <td className="pr-3 tabular-nums whitespace-nowrap">{r.lesson_minutes == null ? '–' : `${r.lesson_minutes} min`}</td>
                            <td className="pr-3 max-w-56"><span className="line-clamp-1">{show(r.interview_notes)}</span></td>
                            <td className="pr-3 text-right"><button onClick={(e) => { e.stopPropagation(); flip(); }} aria-expanded={on} aria-label={`More about ${show(r.code)}`} className="w-8 h-8 rounded-md hover:bg-white inline-flex items-center justify-center"><Icon name={on ? 'chevron-down' : 'chevron-right'} size={15} /></button></td>
                          </tr>
                          {on && (
                            <tr data-person>
                              <td colSpan={8} className="px-5 pb-5 pt-1">
                                <div className="grid gap-5 md:grid-cols-[18rem_1fr] items-start">
                                  <div className="flex flex-col gap-3">
                                    <dl className="divide-y divide-slate-200">{facts.map(([k, v]) => <div key={k} className="flex justify-between gap-3 py-1.5"><dt className="text-slate-600 shrink-0">{k}</dt><dd className="font-semibold text-right">{v}</dd></div>)}</dl>
                                    <div>
                                      <h3 className="font-bold">Interview notes</h3>
                                      {r.interview_notes ? <p className="mt-1 whitespace-pre-line">{String(r.interview_notes)}</p> : null}
                                      <button onClick={() => editNotes(id, String(r.code ?? ''), (r.interview_notes as string | null) ?? '')} className={`${small} mt-1.5`}>{r.interview_notes ? 'Change the notes' : 'Add notes'}</button>
                                    </div>
                                  </div>
                                  <div className="rounded-lg bg-white border border-slate-300 p-4"><h3 className="mb-2 font-bold">Their confusion, topic by topic</h3>
                                    {data.confusion?.curves.some((c) => c.id === id) ? graph(id) : <p className="text-slate-600">Nothing from the confusion meter for this person yet.</p>}</div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </tbody>
                      );
                    })}
                  </table>
                )}
                {data.rows.length > 0 && !listed.length && <p className="px-5 py-4 text-slate-600">Nobody like that.</p>}
              </section>
            </>
          )}
        </div>

        <div className={part === 'ready' ? 'flex flex-col gap-5 print:hidden' : 'hidden'} role="tabpanel" aria-label="Get ready">
          <StudyVersionPicker which={which} onChange={() => setReadyKey((k) => k + 1)} />
          <StudyChecklist which={which} refreshKey={readyKey} onLeft={setLeft} />
          {data && <HowMany groups={groups.map((g) => ({ name: groupName(g.group), n: g.finished }))} />}
        </div>
        {children && <div className={part === 'groups' ? 'flex flex-col gap-5 print:hidden' : 'hidden'} role="tabpanel" aria-label="The two groups">{children}</div>}
        {/* (always there when printing: it's what prints) */}
        <div className={part === 'pilot-report' ? '' : 'hidden print:block'} role="tabpanel" aria-label="Pilot report"><PilotReport which={which} tests={tests} /></div>
      </div>
    </main>
  );
}

/** What the numbers say so far, in a sentence or two, with how sure that is */
function Verdict({ names, gain }: { names: string[]; gain: number[][] }) {
  const [a, b] = gain;
  if (!a || !b) return null;
  const c = compare(a, b), r1 = (n: number) => String(Math.round(Math.abs(n) * 10) / 10);
  const box = 'mt-4 rounded-lg bg-[#e3eef4] px-4 py-3 text-[15px] leading-relaxed';
  if (!c && a.length >= FEWEST && b.length >= FEWEST) return <p className={box} data-verdict><b>Too early to say.</b> Everyone in each group gained exactly the same, so there’s no telling how sure this is.</p>;
  if (!c) return <p className={box} data-verdict><b>Too early to say.</b> It takes at least {FEWEST} finished people in each group for a first look ({names[0]}: {a.length}, {names[1]}: {b.length}).</p>;
  const more = c.diff >= 0 ? names[1] : names[0], sure = c.low > 0 || c.high < 0;
  const size = Math.abs(c.g) < 0.2 ? 'very small' : Math.abs(c.g) < 0.5 ? 'small' : Math.abs(c.g) < 0.8 ? 'medium' : 'large';
  const sign = (n: number) => { const t = Math.abs(n).toFixed(2); return n < 0 && Number(t) ? `−${t}` : t; };
  return (
    <div className={box} data-verdict>
      <p>{r1(c.diff) === '0' ? <><b>So far both groups gained about the same.</b> {sure ? '' : 'More people could still change that.'}</>
        : sure ? <><b>So far “{more}” gained {r1(c.diff)} more</b> of the {PRE} repeated questions, on average: a {size} difference, and more than chance alone would usually give.</>
        : <><b>Not clear yet.</b> So far “{more}” gained {r1(c.diff)} more of the {PRE} repeated questions, on average, but that could still be chance.</>}</p>
      <details className="mt-1 text-sm"><summary className="cursor-pointer text-slate-700">How sure is that?</summary>
        <p className="mt-1 text-slate-700">{names[1]} minus {names[0]}: {sign(c.diff)}, likely between {sign(c.low)} and {sign(c.high)} (95% confidence interval, Welch); Hedges’ g = {sign(c.g)}. {sure ? '' : 'That range includes 0, no difference. '}{a.length} and {b.length} people. This is a first look, not the thesis’s analysis. Decide how many people to have before you start: stopping when the result looks good makes chance look like an effect.</p>
      </details>
    </div>
  );
}

/** How many people to have, before the study starts: what each number of people can show */
function HowMany({ groups }: { groups: { name: string; n: number }[] }) {
  const fewest = groups.length ? Math.min(...groups.map((g) => g.n)) : 0;
  return (
    <section className={card} data-how-many>
      <h2 className="text-lg font-bold">How many people?</h2>
      <p className="text-sm text-slate-600">Finished so far: {groups.map((g) => `${g.name} ${g.n}`).join(', ')}. For an 80% chance of seeing a real difference between the groups (two-sided t-test, 5% level):</p>
      <ul className="mt-3 grid gap-3 sm:grid-cols-3">
        {([['A large difference', 0.8, 'about 8 in 10 of one group beat the other’s average'], ['A medium one', 0.5, 'about 7 in 10 of one group beat the other’s average'], ['A small one', 0.2, 'hard to see without a big study']] as const).map(([name, g, more]) => { const n = peopleNeeded(g); return (
          <li key={name} className="rounded-lg border border-slate-300 px-4 py-3">
            <h3 className="font-semibold">{name} <span className="font-normal text-sm text-slate-600">(d = {g})</span></h3>
            <p className="mt-1"><b className="text-2xl tabular-nums">{n}</b> in each group</p>
            <p className="text-sm text-slate-600">{fewest >= n ? 'You have enough.' : more}</p>
          </li>); })}
      </ul>
      <p className="mt-3 text-sm text-slate-600">With fewer people, the study can still show how it works and what people think of it: say so in the thesis, and give the range, not only the average.</p>
    </section>
  );
}

/** Every person as a dot, stacked where they had the same: an average alone hides how much people differ */
function Dots({ values, names, from, to, what }: { values: number[][]; names: string[]; from: number; to: number; what: string }) {
  const steps = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const x = (v: number) => ((v - from + 0.5) / steps.length) * 100;
  return (
    <div className="mt-3 flex flex-col gap-2">
      {values.map((vs, g) => {
        const avg = vs.length ? vs.reduce((n, v) => n + v, 0) / vs.length : null;
        const most = Math.max(1, ...steps.map((s) => vs.filter((v) => v === s).length));
        // (many people: smaller dots, side by side, so it stays about as tall)
        const size = most > 8 ? 7 : 11, high = Math.min(most, 12), wide = Math.ceil(most / 12);
        return (
          <div key={names[g]} className="flex items-end gap-3">
            <span className="w-28 shrink-0 text-xs text-slate-600">{names[g]}</span>
            <div className="relative flex-1 border-b border-slate-400" style={{ height: high * (size + 2) + 8 }} role="img" aria-label={`${names[g]}: ${steps.map((s) => [s, vs.filter((v) => v === s).length]).filter(([, n]) => n).map(([s, n]) => `${n} with ${s}`).join(', ') || 'nobody yet'} (${what})`}>
              {avg !== null && <span className="absolute inset-y-0 w-0.5 bg-slate-700" style={{ left: `${x(avg)}%` }} title={`Average: ${Math.round(avg * 100) / 100}`} />}
              {steps.map((s) => Array.from({ length: vs.filter((v) => v === s).length }, (_, k) => (
                <span key={`${s}-${k}`} className="absolute rounded-full ring-1 ring-white" title={`${s} ${what}`} style={{ width: size, height: size, left: `calc(${x(s)}% + ${((k % wide) - wide / 2) * (size + 1)}px)`, bottom: 2 + Math.floor(k / wide) * (size + 2), background: GROUP_COLORS[g] }} />
              )))}
            </div>
          </div>
        );
      })}
      <div className="flex gap-3" aria-hidden><span className="w-28 shrink-0" /><div className="flex-1 flex text-xs text-slate-600 tabular-nums">{steps.map((s) => <span key={s} className="flex-1 text-center">{s < 0 ? `−${-s}` : s}</span>)}</div></div>
      <p className="text-xs text-slate-600 text-center">{what[0].toUpperCase() + what.slice(1)}</p>
    </div>
  );
}
