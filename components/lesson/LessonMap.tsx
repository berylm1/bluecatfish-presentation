'use client';

import { useEffect, useMemo, useRef } from 'react';
import Icon from '@/components/Icon';
import { mapStates, type StopState } from '@/lib/canvas/lessonMap';
import { t } from '@/lib/uiText';
import type { LessonParts } from '@/components/lesson/useLesson';

const DOT: Record<StopState, string> = {
  done: 'bg-emerald-600 text-white',
  here: 'bg-amber-400 text-slate-950 ring-4 ring-amber-200',
  reached: 'bg-white text-cyan-800 ring-2 ring-cyan-700',
  ahead: 'bg-white ring-2 ring-slate-300 ring-inset',
};

/** "Where am I?": the lesson's topics and ideas, what's done, where they are, and a tap to go back */
export default function LessonMap({ play, places }: Pick<LessonParts, 'play' | 'places'>) {
  const { player } = play;
  const { map, mapOpen, mapAt, closeMap, goToStop } = places;
  const box = useRef<HTMLDivElement>(null);
  const finished = player.status === 'finished';
  const states = useMemo(() => mapStates(map, mapAt, player.furthest(), finished), [map, mapAt, player, finished]);
  // Opened: the keyboard goes to it, and to where they are on it; closed: back to where it was
  useEffect(() => {
    if (!mapOpen) return;
    const before = document.activeElement as HTMLElement | null;
    const byKeys = !!before?.matches(':focus-visible');   // (opened with the mouse: Space afterwards pauses the lesson, not opens the map again)
    box.current?.focus({ preventScroll: true });
    box.current?.querySelector('[data-stop="here"]')?.scrollIntoView({ block: 'center' });
    return () => { if (byKeys && before?.isConnected) before.focus({ preventScroll: true }); };
  }, [mapOpen]);
  if (!mapOpen) return null;
  const all = [...states.values()], done = all.filter((s) => s === 'done').length;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-slate-950/70 backdrop-blur-sm" onPointerDown={(e) => { if (e.target === e.currentTarget) closeMap(); }}>
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={t('Where am I?')} data-lesson-map
        className="w-[min(66rem,100%)] max-h-full flex flex-col rounded-2xl bg-slate-100 text-slate-900 shadow-2xl outline-none overflow-hidden"
        onKeyDown={(e) => {
          e.stopPropagation();   // (the lesson's own keys wait)
          if (e.key === 'Escape') closeMap();
          if (e.key === 'Tab') {
            const can = [...(box.current?.querySelectorAll<HTMLElement>('button:not([disabled])') ?? [])];
            const first = can[0], last = can[can.length - 1];
            if (e.shiftKey && (document.activeElement === first || document.activeElement === box.current)) { e.preventDefault(); last?.focus(); }
            else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
          }
        }}>
        <div className="shrink-0 flex flex-wrap items-center gap-x-3 gap-y-0.5 px-5 py-3 max-sm:px-4 max-sm:py-2.5 bg-white border-b border-slate-300">
          <Icon name="map" size={24} className="text-cyan-800 shrink-0" />
          <h2 className="flex-1 min-w-0 text-xl max-sm:text-lg font-bold leading-tight">{t('Where am I?')}</h2>
          <button className="shrink-0 px-4 py-2 rounded-full bg-cyan-800 hover:bg-cyan-700 text-white font-semibold" onClick={closeMap} data-map-close>{t('Back to the lesson')}</button>
          <p className="w-full text-sm font-medium text-slate-700">{t('{n} of {total} ideas done. Tap one to go back to it.', { n: done, total: all.length })}</p>
        </div>
        <ol className="min-h-0 overflow-y-auto p-4 max-sm:p-3 grid gap-3 content-start" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 15rem), 1fr))' }}>
          {map.map((topic, n) => {
            const here = !finished && mapAt >= topic.from && mapAt <= topic.to;
            const complete = topic.stops.length > 0 && topic.stops.every((s) => states.get(s.id) === 'done');
            return (
              <li key={n} className={`rounded-xl bg-white p-4 max-sm:p-3 border-2 ${here ? 'border-amber-500' : 'border-slate-300'}`} data-map-topic={here ? 'here' : ''}>
                <h3 className="flex items-start gap-2 font-bold leading-snug">
                  <span className={`shrink-0 w-6 h-6 rounded-full text-sm flex items-center justify-center ${complete ? 'bg-emerald-600 text-white' : here ? 'bg-amber-400 text-slate-950' : 'bg-slate-200 text-slate-800'}`}>{complete ? <Icon name="check-mark" size={14} /> : n + 1}</span>
                  {topic.name || t('Part {n} of {total}', { n: n + 1, total: map.length })}
                </h3>
                <ol className="mt-2.5">
                  {topic.stops.map((s, i) => {
                    const state = states.get(s.id) ?? 'ahead';
                    // (one mark for ideas taught on the same slide)
                    const tag = state === 'here' ? t('You are here') : state === 'reached' ? t('You got this far') : '';
                    const first = i === 0 || topic.stops[i - 1].slide !== s.slide;
                    return (
                      <li key={s.id} className="relative">
                        {/* the path from one idea to the next */}
                        {i < topic.stops.length - 1 && <span aria-hidden className={`absolute left-[17px] top-5 -bottom-3 w-0.5 ${state !== 'ahead' && states.get(topic.stops[i + 1].id) !== 'ahead' ? 'bg-emerald-600' : 'bg-slate-300'}`} />}
                        <button disabled={state === 'ahead'} onClick={() => goToStop(s.slide)} data-stop={state} data-slide={s.slide + 1} aria-current={state === 'here' ? 'step' : undefined}
                          className={`relative w-full flex items-start gap-2.5 text-left rounded-lg pl-2 pr-2 py-1.5 ${state === 'ahead' ? 'text-slate-600' : 'hover:bg-cyan-50 focus-visible:bg-cyan-50'}`}>
                          <span aria-hidden className={`relative shrink-0 mt-0.5 w-5 h-5 rounded-full flex items-center justify-center ${DOT[state]}`}>
                            {state === 'done' ? <Icon name="check-mark" size={12} /> : state === 'here' ? <span className="w-2 h-2 rounded-full bg-slate-950" /> : state === 'reached' ? <Icon name="flag" size={11} /> : null}
                          </span>
                          <span className="min-w-0 leading-snug">
                            {tag && first && <span className={`block text-xs font-bold uppercase tracking-wide ${state === 'here' ? 'text-amber-800' : 'text-cyan-800'}`}>{tag}</span>}
                            <span className={state === 'here' ? 'font-bold' : 'font-medium'}>{s.name}</span>
                            {state === 'here' && s.means && <span className="block text-sm text-slate-700">{s.means}</span>}
                            <span className="sr-only">. {state === 'done' ? t('Done') : state === 'ahead' ? t('Coming up') : ''}</span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
