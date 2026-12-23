'use client';

import Icon, { type IconName } from '@/components/Icon';
import { BOX_PARTS, boxName, partsOf, type BoxPart } from '@/lib/canvas/boxParts';
import type { SlideElement } from '@/lib/canvas/types';

/*
 * The row under the toolbar: the selected box's settings. Each opens in the side panel. Grey until a box is selected;
 * then only the ones that box has (a silent picture has no speaking order). "This slide" is the slide's own settings.
 */
const PARTS: Record<BoxPart, { icon: IconName; name: string; short: string }> = {
  shows: { icon: 'pencil', name: 'What it shows', short: 'Shows' },
  says: { icon: 'speaker', name: 'What the professor says', short: 'Says' },
  order: { icon: 'pointer', name: 'Speaking order and pointing', short: 'Order' },
  place: { icon: 'ruler', name: 'Size and position', short: 'Size' },
};
const tab = 'h-8 px-3 rounded-md text-sm flex items-center gap-1.5 whitespace-nowrap';
const look = (on: boolean) => (on ? 'bg-slate-900 text-white font-semibold' : 'font-medium text-slate-800 hover:bg-slate-200');

export default function BoxRow({ element, cover, open, onSlide, onPart }: {
  element: SlideElement | null;
  /** The cover is being edited */
  cover: boolean;
  /** What the side panel shows now (null: something else, or it's folded) */
  open: BoxPart | 'slide' | null;
  onSlide: () => void;
  onPart: (p: BoxPart) => void;
}) {
  const parts = element ? partsOf(element) : BOX_PARTS;
  return (
    <div className="shrink-0 bg-slate-50 border-b border-slate-300 flex flex-wrap items-center gap-1 px-3 py-1" role="toolbar" aria-label="Settings of the selected box" data-box-row>
      <button className={`${tab} ${look(open === 'slide')}`} aria-pressed={open === 'slide'} onClick={onSlide} data-help="slide-settings"><Icon name="folder" size={15} /> {cover ? 'Cover' : 'This slide'}</button>
      <span className="w-px h-5 bg-slate-300 mx-1" aria-hidden />
      <span data-help="box-settings" className={`w-32 text-sm ${element ? 'font-semibold text-slate-900' : 'text-slate-500'}`} data-box-name>{element ? boxName(element) : 'Nothing selected'}</span>
      {BOX_PARTS.filter((p) => parts.includes(p)).map((p) => (
        <button key={p} disabled={!element} aria-pressed={open === p} onClick={() => onPart(p)} title={element ? PARTS[p].name : 'Click a box on the slide first'} data-box-part={p}
          className={`${tab} ${element ? look(open === p) : 'font-medium text-slate-400 cursor-not-allowed'}`}>
          <Icon name={PARTS[p].icon} size={15} /> <span className="max-[1160px]:hidden">{PARTS[p].name}</span><span className="min-[1161px]:hidden">{PARTS[p].short}</span>
        </button>
      ))}
      {!element && <span className="text-xs text-slate-500 ml-2 max-lg:hidden">Click a box on the slide to change it</span>}
    </div>
  );
}
