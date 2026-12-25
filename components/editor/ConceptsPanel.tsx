'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Icon from '@/components/Icon';
import type { Concept, Deck, DeckConcepts } from '@/lib/canvas/types';
import { builtOn, conceptIssues, conceptSlides } from '@/lib/canvas/concepts';
import { AiBadge } from './AiBadge';
import IdeaMap, { TOPIC_COLORS } from './IdeaMap';
import type { QuizIdeasData } from './LearnerStats';
import { input, label, primary, small } from './ui';

/*
 * "Idea map" in Review: the lesson's ideas (lib/canvas/concepts.ts).
 *   - the chosen idea, at the top: its name, what it means, its slide, what it builds on. Clicking any idea in the list
 *     brings the panel back up to it, and closing it goes back down to where you were
 *   - the list: every idea under its topic
 *   - the map (IdeaMap.tsx): the same in columns, joined by lines, over the editor
 *   - Draft with AI: reads the slides and writes the ideas and their links; yours (changed or added) are kept
 * Every change is an edit like any other (undo, save). The lesson goes by the saved map.
 */

const onColor = 'w-8 h-8 rounded-md hover:bg-white/20 disabled:opacity-40 flex items-center justify-center';

type Props = {
  deck: Deck;
  /** Change the map (an undoable edit); `group`: quick repeats (typing) are one undo step */
  onChange: (fn: (c: DeckConcepts) => void, group?: string) => void;
  /** Put a whole map in (the AI's draft) */
  onDraft: (c: DeckConcepts) => void;
  onGoTo: (slideIndex: number) => void;
  /** The quiz at the end, idea by idea, and asking for it (true) or putting it away */
  quiz: QuizIdeasData | null; onLearners: (on: boolean) => void;
};

export default function ConceptsPanel({ deck, onChange, onDraft, onGoTo, quiz, onLearners }: Props) {
  const [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false });
  const [mapOpen, setMapOpen] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  // An idea clicked: the panel goes back up to its details. Closed: back down to it in the list
  const [find, setFind] = useState('');
  const details = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [goTo, setGoTo] = useState<{ id: string; to: 'details' | 'list' } | null>(null);
  useEffect(() => {
    if (!goTo) return;
    const el = goTo.to === 'details' ? details.current : list.current?.querySelector(`[data-idea="${CSS.escape(goTo.id)}"]`);
    el?.scrollIntoView({ block: goTo.to === 'details' ? 'start' : 'center' });   // (at once: a glide past twenty ideas is a wait)
  }, [goTo]);
  const open = (id: string) => { setSelected(id); setGoTo({ id, to: 'details' }); };
  const shut = () => { if (selected) setGoTo({ id: selected, to: 'list' }); setSelected(null); };
  // (whole, whatever was stored: see conceptMap)
  const concepts = useMemo(() => (deck.concepts ? { ...deck.concepts, ideas: (deck.concepts.ideas ?? []).map((i) => ({ ...i, needs: i.needs ?? [] })), questions: deck.concepts.questions ?? {} } : undefined), [deck.concepts]);
  const ideas = useMemo(() => concepts?.ideas ?? [], [concepts]);
  const slideOf = useMemo(() => (concepts ? conceptSlides(deck, concepts) : new Map<string, number>()), [deck, concepts]);
  const issues = useMemo(() => (concepts ? conceptIssues(deck, concepts) : []), [deck, concepts]);
  const byId = useMemo(() => new Map(ideas.map((c) => [c.id, c])), [ideas]);
  // In the order they're taught, each under its slide's topic
  const topics = useMemo(() => [...new Set(deck.slides.map((s) => s.topic?.trim() ?? ''))].filter(Boolean), [deck.slides]);
  const topicOf = useCallback((c: Concept) => { const at = slideOf.get(c.id); return at === undefined ? '' : deck.slides[at]?.topic?.trim() ?? ''; }, [slideOf, deck.slides]);
  const colorOf = (c: Concept) => { const t = topics.indexOf(topicOf(c)); return t < 0 ? '#475569' : TOPIC_COLORS[t % TOPIC_COLORS.length]; };
  const ordered = useMemo(() => {
    const place = (c: Concept) => { const t = topics.indexOf(topicOf(c)); return (t < 0 ? 999 : t) * 10000 + (slideOf.get(c.id) ?? 9999); };
    return [...ideas].sort((a, b) => place(a) - place(b));
  }, [ideas, topics, topicOf, slideOf]);

  const draft = async () => {
    if (ideas.some((c) => c.byAI) && !window.confirm('Draft the ideas again? The AI’s ideas are written again; the ones you changed or added are kept.')) return;
    setState({ busy: true });
    try {
      const res = await fetch('/api/editor/concepts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ deck }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d.concepts) throw new Error(d.error || 'The ideas couldn’t be drafted');
      onDraft(d.concepts);
      setState({ busy: false });
    } catch (e) {
      setState({ busy: false, error: e instanceof Error ? e.message : String(e) });
    }
  };

  const addIdea = () => {
    const id = `c-${Date.now().toString(36)}`;
    onChange((c) => { c.ideas.push({ id, name: 'New idea', means: '', slide: deck.slides[0]?.id ?? '', needs: [] }); });
    open(id);
  };

  // How the quiz went on an idea; when one it builds on went badly too, that's the place to start
  const scoreOf = (id: string) => (quiz && quiz !== 'loading' && quiz.by === 'ideas' ? quiz.ideas.find((s) => s.id === id && s.answers) : undefined);
  const share = (id: string) => { const s = scoreOf(id); return s ? s.right / s.answers : null; };
  const weak = (c: Concept) => {
    const s = scoreOf(c.id), p = share(c.id);
    if (!s || p === null) return null;
    const first = p < 0.75 && concepts ? builtOn(concepts, c.id).map((x) => ({ x, p: share(x.id) })).filter((o): o is { x: Concept; p: number } => o.p !== null && o.p < 0.75).sort((a, b) => a.p - b.p)[0] : undefined;
    return (
      <div className="rounded-lg bg-[#eef3f7] border border-slate-300 px-3 py-2 text-sm" data-idea-score>
        <b>{s.right} of {s.answers}</b> quiz answers right.
        {first && <span className="block mt-1">Learners also missed <button className="font-semibold underline text-[#134e5e]" onClick={() => open(first.x.id)}>{first.x.name}</button> ({Math.round(first.p * 100)}% right), which this builds on. Start there.</span>}
      </div>
    );
  };

  const editor = (c: Concept) => {
    const at = slideOf.get(c.id);
    const mine = (x: DeckConcepts) => x.ideas.find((i) => i.id === c.id);
    const can = ideas.filter((o) => o.id !== c.id && !c.needs.includes(o.id) && (slideOf.get(o.id) ?? Infinity) <= (at ?? Infinity));
    const leads = ideas.filter((o) => o.needs.includes(c.id));
    const asked = (deck.bank?.questions ?? []).filter((q) => concepts?.questions[q.id] === c.id);
    const chip = 'inline-flex items-center gap-1 px-2.5 min-h-7 rounded-full bg-[#d5e6ef] text-[#134e5e] text-[13px] font-semibold';
    const at1 = ordered.findIndex((o) => o.id === c.id);
    const step = (by: number) => { const to = ordered[at1 + by]; if (to) open(to.id); };
    return (
      <section className="rounded-xl bg-white border border-slate-300 overflow-hidden shadow-sm" data-idea-details>
        <header className="flex items-center gap-1 pl-3.5 pr-1.5 h-11 text-white" style={{ background: colorOf(c) }}>
          <h3 className="flex-1 min-w-0 truncate text-sm font-bold">Idea {at1 + 1} of {ordered.length}</h3>
          <button className={onColor} disabled={at1 <= 0} onClick={() => step(-1)} aria-label="The idea before" title="The idea before"><Icon name="chevron-right" size={16} className="rotate-180" /></button>
          <button className={onColor} disabled={at1 >= ordered.length - 1} onClick={() => step(1)} aria-label="The next idea" title="The next idea"><Icon name="chevron-right" size={16} /></button>
          <button className={onColor} onClick={() => (mapOpen ? setSelected(null) : shut())} aria-label="Close this idea" title={mapOpen ? 'Close' : 'Back to the list'}><Icon name="close" size={15} /></button>
        </header>
        <div className="p-3.5 flex flex-col gap-3.5">
          <label className="block">
            <span className={label}>The idea<AiBadge show={c.byAI} short /></span>
            <input className={`${input} font-semibold`} value={c.name} maxLength={80}
              onChange={(e) => onChange((x) => { const i = mine(x); if (i) { i.name = e.target.value; delete i.byAI; } }, `idea-name-${c.id}`)} />
          </label>
          <label className="block">
            <span className={label}>What it means</span>
            <textarea className={input} rows={4} value={c.means} maxLength={240}
              onChange={(e) => onChange((x) => { const i = mine(x); if (i) { i.means = e.target.value; delete i.byAI; } }, `idea-means-${c.id}`)} />
          </label>
          <div>
            <span className={label} id={`taught-${c.id}`}>Taught on</span>
            <div className="flex gap-1.5">
              <select className={`${input} flex-1 min-w-0`} value={c.slide} aria-labelledby={`taught-${c.id}`}
                onChange={(e) => onChange((x) => { const i = mine(x); if (i) { i.slide = e.target.value; delete i.byAI; } })}>
                {at === undefined && <option value={c.slide}>(a slide that’s gone)</option>}
                {deck.slides.map((s, n) => <option key={s.id} value={s.id}>Slide {n + 1}{s.topic ? ` · ${s.topic.trim()}` : ''}</option>)}
              </select>
              {at !== undefined && <button className={small} onClick={() => { setMapOpen(false); onGoTo(at); }}>See it</button>}
            </div>
          </div>
          <div>
            <span className={label}>Builds on <span className="font-normal text-slate-600">(needed first)</span></span>
            <div className="flex flex-wrap gap-1.5">
              {c.needs.map((n) => (
                <span key={n} className={chip}>
                  <button className="hover:underline text-left" onClick={() => open(n)}>{byId.get(n)?.name ?? '?'}</button>
                  <button aria-label={`Remove the link to ${byId.get(n)?.name ?? 'it'}`} title="Remove the link" className="w-6 h-6 -mr-1.5 rounded-full hover:bg-white flex items-center justify-center" onClick={() => onChange((x) => { const i = mine(x); if (i) { i.needs = i.needs.filter((y) => y !== n); delete i.byAI; } })}><Icon name="close" size={11} /></button>
                </span>
              ))}
              {!c.needs.length && <span className="text-sm text-slate-600">Nothing: it’s a starting idea.</span>}
            </div>
            {can.length > 0 && (
              <select className={`${input} mt-2`} value="" aria-label="Add an idea it builds on" onChange={(e) => { const v = e.target.value; if (v) onChange((x) => { const i = mine(x); if (i) { i.needs.push(v); delete i.byAI; } }); }}>
                <option value="">+ Add an idea it builds on…</option>
                {can.map((o) => <option key={o.id} value={o.id}>{o.name} (slide {(slideOf.get(o.id) ?? 0) + 1})</option>)}
              </select>
            )}
          </div>
          {leads.length > 0 && (
            <div>
              <span className={label}>Leads to</span>
              <div className="flex flex-wrap gap-1.5">{leads.map((o) => <button key={o.id} className={`${chip} hover:underline text-left`} onClick={() => open(o.id)}>{o.name}</button>)}</div>
            </div>
          )}
          {asked.length > 0 && (
            <div>
              <span className={label}>The classmates’ questions about it</span>
              <ul className="list-disc pl-4 text-sm text-slate-700 flex flex-col gap-1">{asked.map((q) => <li key={q.id}>{q.q}</li>)}</ul>
            </div>
          )}
          {weak(c)}
          <button className={`${small} self-start !text-rose-800`} onClick={() => {
            if (!window.confirm(`Remove “${c.name}” from the map?`)) return;
            onChange((x) => {
              x.ideas = x.ideas.filter((i) => i.id !== c.id);
              for (const i of x.ideas) i.needs = i.needs.filter((n) => n !== c.id);
              for (const k of Object.keys(x.questions)) if (x.questions[k] === c.id) delete x.questions[k];
              if (x.quiz) for (const k of Object.keys(x.quiz)) if (x.quiz[k] === c.id) delete x.quiz[k];
            });
            setSelected(null);
          }}>Remove this idea</button>
        </div>
      </section>
    );
  };

  const sel = selected ? byId.get(selected) ?? null : null;
  const listed = ordered.filter((c) => `${c.name} ${c.means}`.toLowerCase().includes(find.trim().toLowerCase()));

  return (
    <div className="flex flex-col gap-3 text-sm text-slate-700" data-ideas-panel>
      <p className="leading-snug">What the slides teach, and which idea builds on which. The professor and the classmates go by it.</p>
      <div className="flex flex-wrap gap-2">
        {ideas.length > 0 ? <button className={primary} onClick={() => setMapOpen(true)} data-open-map>Open the map</button>
          : <button className={primary} disabled={state.busy} onClick={draft}>{state.busy ? 'Reading the slides…' : 'Draft with AI'}</button>}
        <button className={small} onClick={addIdea} disabled={!deck.slides.length}>+ Add an idea</button>
        {ideas.length > 0 && <button className={small} disabled={state.busy} onClick={draft}>{state.busy ? 'Reading the slides…' : 'Draft again with AI'}</button>}
      </div>
      {state.error && <p className="text-rose-800">{state.error}</p>}
      {!ideas.length && !state.busy && <p>No map yet. “Draft with AI” reads the slides and writes one for you to check (about half a minute).</p>}
      {concepts && ideas.length > 0 && (
        <label className="flex items-center gap-2">
          <input type="checkbox" className="w-4 h-4 accent-cyan-700" checked={!concepts.off} onChange={(e) => onChange((x) => { if (e.target.checked) delete x.off; else x.off = true; })} />
          Use it in the lesson
        </label>
      )}
      {issues.length > 0 && (
        <ul className="rounded-lg bg-amber-50 border border-amber-300 px-3 py-2 flex flex-col gap-1.5 text-amber-950">
          {issues.map((i, n) => <li key={n} className="flex gap-2"><Icon name="warning" size={14} className="mt-0.5 shrink-0" />{i.id ? <button className="text-left underline" onClick={() => open(i.id)}>{i.text}</button> : <span>{i.text}</span>}</li>)}
        </ul>
      )}
      {/* (room above it when the panel scrolls up to it) */}
      <div ref={details} className="scroll-mt-2 empty:hidden">{sel && !mapOpen ? editor(sel) : null}</div>
      {/* the list: the map as plain text, under its topics */}
      {ideas.length > 0 && (
        <div ref={list} className="flex flex-col gap-4" data-idea-list>
          {ideas.length > 8 && <input type="search" className={input} value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find an idea" aria-label="Find an idea in the list" />}
          {!listed.length && <p className="text-slate-600">No idea has “{find.trim()}” in it.</p>}
          {[...topics, ''].map((t) => {
            const mine = listed.filter((c) => (t ? topicOf(c) === t : !topics.includes(topicOf(c))));
            if (!mine.length) return null;
            return (
              <section key={t || '(none)'}>
                <h4 className="flex items-center gap-2 mb-1.5 text-[13px] font-bold text-slate-900"><span className="w-3 h-3 rounded-sm shrink-0" style={{ background: colorOf(mine[0]) }} />{t || (mine.some((c) => slideOf.has(c.id)) ? 'No topic yet' : 'No slide any more')}</h4>
                <ol className="rounded-lg border border-slate-300 divide-y divide-slate-200 overflow-hidden">
                  {mine.map((c) => {
                    const at = slideOf.get(c.id);
                    return (
                      <li key={c.id} data-idea={c.id}>
                        <button className={`w-full text-left px-3 py-2 ${selected === c.id ? 'bg-[#d5e6ef]' : 'bg-white hover:bg-slate-50'}`} aria-expanded={selected === c.id} onClick={() => open(c.id)}>
                          <span className="flex items-baseline gap-2">
                            <span className="font-semibold text-slate-900 flex-1 min-w-0">{c.name}</span>
                            <span className="text-xs text-slate-600 shrink-0">{at === undefined ? 'no slide' : `slide ${at + 1}`}</span>
                          </span>
                          {c.means && <span className="block mt-0.5 text-[13px] leading-snug text-slate-600 line-clamp-2">{c.means}</span>}
                          {c.needs.length > 0 && <span className="block mt-0.5 text-[13px] leading-snug text-[#134e5e]">Builds on {c.needs.map((n) => byId.get(n)?.name ?? '?').join(', ')}</span>}
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </section>
            );
          })}
        </div>
      )}
      {/* each of the classmates' questions, and the idea it's about */}
      {concepts && ideas.length > 0 && (deck.bank?.questions.length ?? 0) > 0 && (
        <details>
          <summary className="cursor-pointer font-semibold text-slate-900">The classmates’ questions ({Object.keys(concepts.questions).length} of {deck.bank!.questions.length} with an idea)</summary>
          <ul className="mt-2 flex flex-col gap-3">
            {deck.bank!.questions.map((q) => (
              <li key={q.id}>
                <span className="block">{q.q}</span>
                <select className={`${input} mt-1`} value={concepts.questions[q.id] ?? ''} aria-label="The idea it’s about"
                  onChange={(e) => onChange((x) => { if (e.target.value) x.questions[q.id] = e.target.value; else delete x.questions[q.id]; })}>
                  <option value="">(no idea: matched by its words)</option>
                  {ideas.map((c) => <option key={c.id} value={c.id}>{c.name} (slide {(slideOf.get(c.id) ?? 0) + 1})</option>)}
                </select>
              </li>
            ))}
          </ul>
        </details>
      )}
      {mapOpen && concepts && (
        <IdeaMap ideas={ideas} slideOf={slideOf} topics={topics} topicOf={topicOf} selected={selected} onSelect={setSelected} quiz={quiz} onLearners={onLearners}
          onStep={(by) => { const i = ordered.findIndex((c) => c.id === selected); const to = ordered[i < 0 ? (by > 0 ? 0 : ordered.length - 1) : i + by]; if (to) setSelected(to.id); }}
          neededIds={sel ? new Set(builtOn(concepts, sel.id).map((c) => c.id)) : new Set()} onClose={() => { setMapOpen(false); if (selected) setGoTo({ id: selected, to: 'details' }); }}>
          {sel && editor(sel)}
        </IdeaMap>
      )}
    </div>
  );
}
