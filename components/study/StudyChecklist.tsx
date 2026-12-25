'use client';

/**
 * /studyResults: "Ready for the study?" (app/api/study/results/ready). What can be checked is checked each time the
 * page opens (or "Check again"); the people's checks are ticked here, saved for everyone editing. What's
 * left comes first.
 */

import { useCallback, useEffect, useState } from 'react';
import Icon from '@/components/Icon';
import { small } from '@/components/editor/ui';
import type { StudyId } from '@/lib/study/content';

type Item = { id: string; group: string; label: string; ok: boolean; detail: string; manual?: boolean };
type State = { ready: boolean; items: Item[] };
type QuizCheck = { lesson: string; slides: number; results: { id: string; q: string; answer: string; verdict: 'taught' | 'partly' | 'not'; slides: number[]; note: string }[] };
type ExtrasCheck = { lesson: string; slides: number; extras: number; results: { id: string; kind: 'bank' | 'helper'; where: string; label: string; added: string[] | null }[] };
const VERDICT = { taught: { icon: '✓', text: 'Taught', tone: 'bg-emerald-700' }, partly: { icon: '~', text: 'Only partly', tone: 'bg-amber-700' }, not: { icon: '✗', text: 'Not in the lesson', tone: 'bg-red-600' } } as const;

const ai = 'min-h-8 px-2.5 rounded-md bg-[#ded6f3] hover:bg-[#cfc4ee] text-violet-950 text-xs font-bold flex items-center gap-1.5 disabled:opacity-50';

/** which: the study (each has its own frozen version, test runs and ticks) */
export default function StudyChecklist({ refreshKey = 0, which = 1, onLeft }: { refreshKey?: number; which?: StudyId; /** How many are still to do (the page's tab says so) */ onLeft?: (n: number | null) => void }) {
  const post = (path: string) => fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ study: which }) });
  const [state, setState] = useState<State | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quiz, setQuiz] = useState<QuizCheck | null>(null);
  const [quizBusy, setQuizBusy] = useState(false);
  // The study's lesson's extras against its slides (app/api/study/results/extrascheck), and making the lesson
  const [extras, setExtras] = useState<ExtrasCheck | null>(null);
  const [extrasBusy, setExtrasBusy] = useState(false);
  const checkExtras = async () => {
    setExtrasBusy(true);
    try {
      const r = await post('/api/study/results/extrascheck');
      const d = await r.json();
      if (!r.ok) setError(d.error ?? `Error ${r.status}`);
      else { setExtras(d); setError(null); }
    } catch (e) {
      setError(String(e));
    } finally {
      setExtrasBusy(false);
    }
  };
  const [making, setMaking] = useState(false);
  const makeStudyLesson = async () => {
    if (!window.confirm('Make “Blue Catfish (study)” from the original lesson? Its slides are copied (with their recordings); its classmate questions and helper slides are written again when you save it, from its slides only.')) return;
    setMaking(true);
    try {
      const r = await fetch('/api/editor/study-lesson', { method: 'POST' });
      const d = await r.json();
      if (!r.ok) setError(d.error ?? `Error ${r.status}`);
      else { setError(d.warnings?.length ? d.warnings.join(' · ') : null); window.open(`/slideEditor?lesson=${encodeURIComponent(d.lesson.id)}`, '_blank', 'noopener'); }
    } finally {
      setMaking(false);
      load();
    }
  };
  // Each quiz question against the study's lesson, its base slides only (app/api/study/results/quizcheck)
  const checkQuiz = async () => {
    setQuizBusy(true);
    try {
      const r = await post('/api/study/results/quizcheck');
      const d = await r.json();
      if (!r.ok) setError(d.error ?? `Error ${r.status}`);
      else { setQuiz(d); setError(null); }
    } catch (e) {
      setError(String(e));
    } finally {
      setQuizBusy(false);
    }
  };

  const load = useCallback(async () => {
    setBusy(true);
    try {
      const r = await fetch(`/api/study/results/ready${which === 2 ? '?study=2' : ''}`);
      const d = await r.json();
      if (!r.ok) setError(d.error ?? `Error ${r.status}`);
      else { setState(d); setError(null); }
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }, [which]);
  useEffect(() => { load(); }, [load, refreshKey]);

  const tick = async (id: string, done: boolean) => {
    setState((s) => (s ? { ...s, items: s.items.map((i) => (i.id === id ? { ...i, ok: done } : i)) } : s));
    const r = await fetch('/api/study/results/ready', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, done, study: which }) });
    if (!r.ok) setError((await r.json().catch(() => ({}))).error ?? `Error ${r.status}`);
    load();
  };

  const left = state?.items.filter((i) => !i.ok).length ?? null;
  useEffect(() => { onLeft?.(left); }, [left]);

  if (!state) return error ? <p className="rounded-lg bg-red-100 text-red-900 px-4 py-3 text-sm">{error}</p> : <p className="text-sm text-slate-600">Checking what’s ready…</p>;
  const item = (i: Item) => (
    <li key={i.id} className="flex gap-3 items-start py-3">
      {i.manual ? (
        <input type="checkbox" checked={i.ok} onChange={(e) => tick(i.id, e.target.checked)} aria-label={i.label} title="Tick it when it’s done" className="mt-0.5 w-5 h-5 accent-cyan-700 shrink-0 cursor-pointer" />
      ) : (
        <span aria-hidden className={`mt-0.5 w-5 h-5 shrink-0 rounded-full flex items-center justify-center ${i.ok ? 'bg-emerald-200 text-emerald-900' : 'bg-amber-200 text-amber-950'}`}>{i.ok ? <Icon name="check-mark" size={11} /> : <b className="text-xs">!</b>}</span>
      )}
      <span className="flex-1 min-w-0 text-sm leading-snug">
        <span className="font-semibold">{i.label}</span><span className="sr-only">{i.ok ? ' (done)' : ' (to do)'}</span>
        <span className="block text-slate-600">{i.detail}</span>
      </span>
      {i.id === 'study_lesson' && !i.ok && /^Not yet/.test(i.detail) && <button onClick={makeStudyLesson} disabled={making} className={`${small} shrink-0`}>{making ? 'Making it…' : 'Make it from the original'}</button>}
      {i.id === 'extras_checked' && <button onClick={checkExtras} disabled={extrasBusy} className={`${ai} shrink-0`}><Icon name="sparkle" size={13} />{extrasBusy ? 'Checking… (a minute or two)' : 'Check the extras'}</button>}
      {i.id === 'quiz_checked' && <button onClick={checkQuiz} disabled={quizBusy} className={`${ai} shrink-0`}><Icon name="sparkle" size={13} />{quizBusy ? 'Checking… (about a minute)' : 'Check the quizzes'}</button>}
    </li>
  );
  const todo = state.items.filter((i) => !i.ok), done = state.items.filter((i) => i.ok);
  return (
    <section className="rounded-xl bg-white border border-slate-300 p-5 flex flex-col gap-3" aria-labelledby="ready-title">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="ready-title" className="text-lg font-bold flex-1">{state.ready ? 'Ready for the study' : `Still to do (${todo.length})`}</h2>
        <button onClick={load} disabled={busy} className={small}>{busy ? 'Checking…' : 'Check again'}</button>
      </div>
      {todo.length > 0 ? <ul className="divide-y divide-slate-200 border-y border-slate-200" data-todo>{todo.map(item)}</ul> : <p className="text-sm text-slate-700">Everything on the list is done.</p>}
      {done.length > 0 && (
        <details open={!todo.length}>
          <summary className="cursor-pointer text-sm font-semibold">Done ({done.length})</summary>
          <ul className="mt-1 divide-y divide-slate-200" data-done>{done.map(item)}</ul>
        </details>
      )}
      {extras && (
        <div className="border-t border-slate-200 pt-4">
          <div className="flex flex-wrap items-baseline gap-2">
            <h3 className="font-semibold text-sm flex-1">The extras against {extras.lesson} ({extras.slides} slides)</h3>
            <span className="text-xs text-slate-600">
              {extras.results.filter((r) => r.added && r.added.length === 0).length} of {extras.extras} add nothing · the classmates’ questions with their answer slides, and the helper slides
            </span>
            <button onClick={() => setExtras(null)} className="text-xs font-semibold underline">Close</button>
          </div>
          {extras.extras === 0 ? <p className="mt-2 text-sm text-slate-600">No extras yet: Save the study’s lesson in the editor to write them.</p> : (
            <ul className="mt-2 flex flex-col gap-1.5">
              {/* (the ones adding something first) */}
              {[...extras.results].sort((a, b) => (b.added?.length ?? 99) - (a.added?.length ?? 99)).map((r) => {
                const v = r.added === null ? VERDICT.partly : r.added.length ? VERDICT.not : VERDICT.taught;
                return (
                  <li key={r.id} className="flex gap-2.5 items-start text-sm">
                    <span aria-hidden className={`mt-0.5 w-4 h-4 shrink-0 rounded-full text-xs leading-4 text-center font-bold text-white ${v.tone}`}>{v.icon}</span>
                    <span className="leading-snug">
                      <span className="font-medium">{r.kind === 'bank' ? `A classmate asks: “${r.label}”` : r.label}</span>
                      <span className="sr-only"> ({r.added === null ? 'not checked' : r.added.length ? 'adds facts' : 'adds nothing'})</span>
                      <span className="block text-xs text-slate-600">{r.kind === 'bank' ? 'Question bank' : 'Helper slide'} · {r.where}</span>
                      {r.added === null && <span className="block text-xs text-amber-800">The check skipped this one: check again</span>}
                      {r.added && r.added.length > 0 && <span className="block text-xs text-red-800">Adds: {r.added.join('; ')}</span>}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="mt-2 text-xs text-slate-600">The AI&apos;s reading. Fix or delete what adds something in the editor (the topic&apos;s questions, or the slide&apos;s helper), Save and Publish, then check again and tick “The extras only re-explain the slides” above.</p>
        </div>
      )}
      {quiz && (
        <div className="border-t border-slate-200 pt-4">
          <div className="flex flex-wrap items-baseline gap-2">
            <h3 className="font-semibold text-sm flex-1">The quizzes against {quiz.lesson} ({quiz.slides} slides)</h3>
            <span className="text-xs text-slate-600">
              {quiz.results.filter((r) => r.verdict === 'taught').length} of {quiz.results.length} taught · the base slides only (no helper slides, classmates or introductions)
            </span>
            <button onClick={() => setQuiz(null)} className="text-xs font-semibold underline">Close</button>
          </div>
          <ul className="mt-2 flex flex-col gap-1.5">
            {quiz.results.map((r) => (
              <li key={r.id} className="flex gap-2.5 items-start text-sm">
                <span aria-hidden className={`mt-0.5 w-4 h-4 shrink-0 rounded-full text-xs leading-4 text-center font-bold text-white ${VERDICT[r.verdict].tone}`}>{VERDICT[r.verdict].icon}</span>
                <span className="leading-snug">
                  <span className="font-medium">{r.q}</span>
                  <span className="sr-only"> ({VERDICT[r.verdict].text})</span>
                  <span className="block text-xs text-slate-600">
                    {r.id.startsWith('s') ? 'Written answer' : <>Answer: {r.answer}</>}
                    {r.slides.length > 0 && <> · slide{r.slides.length === 1 ? '' : 's'} {r.slides.join(', ')}</>}
                  </span>
                  {r.note && <span className={`block text-xs ${r.verdict === 'taught' ? 'text-slate-600' : 'text-amber-800'}`}>{r.note}</span>}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-slate-600">The AI&apos;s reading: look over anything not ✓, then tick “The quizzes match the final lesson” above. Questions are in lib/study/content.ts.</p>
        </div>
      )}
      {error && <p className="rounded-lg bg-red-100 text-red-900 px-4 py-2 text-sm">{error}</p>}
    </section>
  );
}
