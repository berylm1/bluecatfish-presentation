'use client';

import type { Dispatch, SetStateAction } from 'react';
import type { PdfOptions } from './exportPdf';
import { btn, primary } from './ui';

/** Download as a PDF: which kind, and what's in it (the file itself: exportPdf.tsx) */
export default function PdfDialog({ opts, setOpts, onClose, onDownload }: { opts: PdfOptions; setOpts: Dispatch<SetStateAction<PdfOptions>>; onClose: () => void; onDownload: () => void }) {
  return (
    <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4" role="dialog" aria-label="Download as a PDF" onPointerDown={() => onClose()}>
      <div className="w-full max-w-sm rounded-xl bg-white shadow-2xl p-5 text-sm text-slate-800 flex flex-col gap-3" onPointerDown={(e) => e.stopPropagation()} data-help="pdf">
        <h2 className="text-lg font-bold text-slate-900">Download as a PDF</h2>
        <div className="flex flex-col gap-2" aria-label="PDF options">
          <label className="flex items-start gap-2">
            <input type="radio" name="pdf-kind" className="mt-1" checked={opts.kind === 'script'} onChange={() => setOpts((o) => ({ ...o, kind: 'script' }))} />
            <span><b>Teacher script</b><br /><span className="text-xs text-slate-500">One slide per page, each part with what the professor says</span></span>
          </label>
          <label className="flex items-start gap-2">
            <input type="radio" name="pdf-kind" className="mt-1" checked={opts.kind === 'handout'} onChange={() => setOpts((o) => ({ ...o, kind: 'handout' }))} />
            <span><b>Handout</b><br /><span className="text-xs text-slate-500">Just the slides, two per page, for learners</span></span>
          </label>
          <label className="flex items-start gap-2">
            <input type="radio" name="pdf-kind" className="mt-1" checked={opts.kind === 'narration'} onChange={() => setOpts((o) => ({ ...o, kind: 'narration' }))} />
            <span><b>Narration only</b><br /><span className="text-xs text-slate-500">Just what the professor says, in order: no pictures</span></span>
          </label>
          <label className="flex items-start gap-2">
            <input type="radio" name="pdf-kind" className="mt-1" checked={opts.kind === 'worksheet'} onChange={() => setOpts((o) => ({ ...o, kind: 'worksheet' }))} />
            <span><b>Worksheet</b><br /><span className="text-xs text-slate-500">The hands-on questions and the quiz to do on paper, with an answer key on the last page</span></span>
          </label>
          <div className="border-t border-slate-200 pt-2 flex flex-col gap-1.5">
            <label className={`flex items-center gap-2 text-xs ${opts.kind === 'handout' ? 'opacity-40' : ''}`}>
              <input type="checkbox" disabled={opts.kind === 'handout'} checked={opts.helpers && opts.kind !== 'handout'} onChange={(e) => setOpts((o) => ({ ...o, helpers: e.target.checked }))} />
              Extra-help slides (after each slide)
            </label>
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={opts.sources} onChange={(e) => setOpts((o) => ({ ...o, sources: e.target.checked }))} />
              Sources page at the end
            </label>
          </div>
        </div>
        <div className="flex gap-2 justify-end">
          <button className={btn} onClick={() => onClose()}>Cancel</button>
          <button className={primary} onClick={() => { onDownload(); }}>Download</button>
        </div>
      </div>
    </div>
  );
}
