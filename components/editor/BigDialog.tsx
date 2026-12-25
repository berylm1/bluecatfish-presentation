'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import Icon from '@/components/Icon';

/**
 * A large window over the whole editor, for something that needs the room (the idea map, how learners did). It hangs on
 * the page itself, not where it's opened from: the editor's middle and right side are layers of their own, so one opened
 * inside them came up behind the toolbars, its top and its Close button hidden.
 */
export default function BigDialog({ title, about, actions, onClose, onStep, children, name }: {
  /** The left and right arrows: the one before, the next */
  onStep?: (by: number) => void;
  title: string; about?: ReactNode; actions?: ReactNode; onClose: () => void; children: ReactNode; name: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const step = useRef(onStep);
  step.current = onStep;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    // (first in line: Escape closes this, and none of the editor's own keys, Delete among them, act on the slide behind it)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); close.current(); return; }
      // (Tab goes round inside the window: the editor behind it can't be reached)
      if (e.key === 'Tab' && box.current) {
        const all = [...box.current.querySelectorAll<HTMLElement>('a[href],button,input,select,textarea,summary,[tabindex="0"]')].filter((x) => !x.matches(':disabled') && x.getClientRects().length);
        const now = document.activeElement, inside = box.current.contains(now) && now !== box.current;
        const to = e.shiftKey ? (!inside || now === all[0] ? all.at(-1) : null) : (!inside || now === all.at(-1) ? all[0] : null);
        if (to) { e.preventDefault(); to.focus(); }
        return;
      }
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement)?.tagName ?? '');
      if (!typing && step.current && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); e.stopPropagation(); step.current(e.key === 'ArrowLeft' ? -1 : 1); return; }
      if (!typing && (/^(Delete|Backspace|Arrow|Page)/.test(e.key) || ((e.ctrlKey || e.metaKey) && /^[dv]$/i.test(e.key)))) e.stopPropagation();
    };
    window.addEventListener('keydown', onKey, true);
    return () => { window.removeEventListener('keydown', onKey, true); before?.focus?.({ preventScroll: true }); };
  }, []);
  return createPortal(
    <div className="fixed inset-0 z-[900] bg-slate-950/60 flex items-center justify-center p-4" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} data-big-dialog={name}
        className="w-full max-w-[1500px] h-full max-h-[1000px] rounded-2xl bg-[#e9eef4] text-slate-900 shadow-2xl flex flex-col overflow-hidden outline-none">
        <header className="shrink-0 flex flex-wrap items-center gap-x-3 gap-y-1 pl-5 pr-3 py-2.5 bg-white border-b border-slate-300">
          <h2 className="text-lg font-bold">{title}</h2>
          {about && <p className="text-sm text-slate-600">{about}</p>}
          <span className="flex-1" />
          {actions}
          <button onClick={onClose} data-close-dialog className="h-9 px-3 rounded-md border border-slate-400 bg-white hover:bg-slate-100 text-sm font-semibold flex items-center gap-1.5"><Icon name="close" size={15} /> Close</button>
        </header>
        <div className="flex-1 min-h-0 flex">{children}</div>
      </div>
    </div>, document.body);
}
