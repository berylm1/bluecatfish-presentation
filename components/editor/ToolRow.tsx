'use client';

import { Fragment, useState, type ReactNode } from 'react';
import Icon from '@/components/Icon';
import type { SlideElement } from '@/lib/canvas/types';
import Menu, { MenuHeading, MenuItem } from './Menu';
import { ACTIVITY_GROUPS, SHAPES, VISUAL_GROUPS, activityTemplate, shapeTemplate, visualTemplate } from './templates';
import { tool, toolIcon } from './ui';
import type { Layer } from './useEditorDeck';

/*
 * The slide's own toolbar, the whole width of the editor: fold the slide list, add to the slide, have the AI rewrite it,
 * the slide or its helper; then the helper box ("where is…"), which slide this is, and fold the side panel.
 */
export default function ToolRow({ leftOpen, rightOpen, onSide, onText, onPicture, onAdd, onHandsOn, handsOnBusy, onRewrite, rewriteBusy, rewriteText, setRewriteText,
  layer, onLayer, helperState, onMorph, onAiHelper, onNoHelper, slideNumber, slideCount, topic, helper }: {
  leftOpen: boolean;
  rightOpen: boolean;
  onSide: (side: 'left' | 'right') => void;
  onText: () => void;
  onPicture: () => void;
  onAdd: (el: SlideElement) => void;
  /** The AI makes a hands-on slide from this one */
  onHandsOn: () => void;
  handsOnBusy: boolean;
  onRewrite: (instruction: string) => void;
  rewriteBusy: boolean;
  rewriteText: string;
  setRewriteText: (v: string) => void;
  layer: Layer;
  onLayer: (l: Layer) => void;
  helperState: 'none' | 'off' | 'ai' | 'yours';
  /** Play the slide turning into its helper */
  onMorph: () => void;
  onAiHelper: () => void;
  onNoHelper: () => void;
  slideNumber: number;
  slideCount: number;
  topic?: string;
  /** The "ask the helper" box */
  helper: ReactNode;
}) {
  return (
    <div className="shrink-0 bg-white border-b border-slate-300 flex flex-wrap items-center gap-1 px-3 py-1" data-canvas-toolbar>
      <button className={`${toolIcon} ${leftOpen ? '' : 'bg-slate-200'}`} onClick={() => onSide('left')} title={leftOpen ? 'Hide the slide list' : 'Show the slide list'} aria-label="Slide list" aria-pressed={leftOpen}><Icon name="panel-left" size={18} /></button>
      <span className="w-px h-6 bg-slate-300 mx-1 hidden sm:block" />
      <div className="flex flex-wrap items-center gap-0.5" role="group" aria-label="Add to this slide" data-add-group>
        <button data-help="add-text" className={tool} onClick={onText} title="Add a text box"><Icon name="text" size={16} /> <span className="hidden min-[900px]:inline">Text</span></button>
        <button data-help="add-image" className={tool} onClick={onPicture} title="Add a picture"><Icon name="image" size={16} /> <span className="hidden min-[900px]:inline">Picture</span></button>
        <Menu help="add-chart" className={tool} title="A chart, a diagram or a shape" label={<><Icon name="chart" size={16} /> <span className="hidden min-[900px]:inline">Chart</span> <Icon name="chevron-down" size={13} /></>} width="w-[32rem]">
          {(close) => (
            <div className="grid grid-cols-2 gap-x-2" data-chart-menu>
              {/* charts and diagrams on the left; math and the shapes on the right */}
              {[VISUAL_GROUPS.slice(0, 2), VISUAL_GROUPS.slice(2)].map((col, c) => (
                <div key={c} className="flex flex-col">
                  {col.map(([group, kinds]) => (
                    <Fragment key={group}>
                      <MenuHeading>{group}</MenuHeading>
                      {kinds.map(([k, name]) => <MenuItem key={k} onClick={() => { close(); onAdd(visualTemplate(k)); }}>{name}</MenuItem>)}
                    </Fragment>
                  ))}
                  {c === 1 && <ShapePicker onAdd={(el) => { close(); onAdd(el); }} />}
                </div>
              ))}
            </div>
          )}
        </Menu>
        {layer !== 'cover' && <Menu help="hands-on" className={tool} label={handsOnBusy ? 'Making a hands-on slide…' : <><Icon name="hands-on-activity" size={16} /> <span className="hidden min-[900px]:inline">Hands-on</span> <Icon name="chevron-down" size={13} /></>} disabled={!!handsOnBusy} width="w-72">
          {(close) => (
            <>
              <MenuItem onClick={() => { close(); onHandsOn(); }} hint="The AI makes a hands-on slide from what this slide teaches"><span className="text-violet-700"><Icon name="sparkle" size={14} /> Hands-on slide from this slide</span></MenuItem>
              {ACTIVITY_GROUPS.map(([group, kinds]) => (
                <Fragment key={group}>
                  <MenuHeading>{group} (an example to edit)</MenuHeading>
                  {kinds.map(([k, name]) => <MenuItem key={k} onClick={() => { close(); onAdd(activityTemplate(k)); }}>{name}</MenuItem>)}
                </Fragment>
              ))}
            </>
          )}
        </Menu>}
      </div>
      <span className="w-px h-6 bg-slate-300 mx-1 hidden sm:block" />
      {/* The AI writes this slide again, as asked (violet: the AI's) */}
      {layer === 'cover' ? (
        <span className="text-sm text-slate-700 truncate min-w-0 flex-1" data-cover-note><b>Cover</b><span className="hidden min-[900px]:inline">: what people see first, and the lesson’s card on the Presentations page</span></span>
      ) : <Menu help="rewrite" className={`${tool} !text-violet-800 hover:!bg-violet-50`} disabled={rewriteBusy} width="w-80" title="The AI writes this slide again, the way you ask"
        label={rewriteBusy ? <><span className="w-3.5 h-3.5 rounded-full border-2 border-violet-200 border-t-violet-700 animate-spin" aria-hidden /> Rewriting…</> : <><Icon name="sparkle" size={16} /> <span className="hidden min-[900px]:inline">Rewrite</span> <Icon name="chevron-down" size={13} /></>}>
        {(close) => (
          <div data-rewrite-menu className="flex flex-col">
            <MenuHeading>Rewrite this slide</MenuHeading>
            {([
              ['Make it simpler', 'Make this slide simpler: fewer and easier words, one idea at a time'],
              ['Add an example', 'Add a concrete everyday example of what this slide teaches'],
              ['Shorten the words', 'Shorten what is shown and what the professor says, keeping the main point'],
              ['Make it more visual', 'Show this with a chart, a diagram or a picture instead of bullets, where it fits'],
              ['Turn it into a question', 'Turn this slide into a hands-on box that asks the learner about what it teaches'],
            ] as const).map(([name, ask]) => <MenuItem key={name} onClick={() => { close(); onRewrite(ask); }}>{name}</MenuItem>)}
            <form className="p-1.5 pt-2 mt-1 border-t border-slate-200 flex flex-col gap-1.5" onSubmit={(e) => { e.preventDefault(); if (rewriteText.trim()) { close(); onRewrite(rewriteText); } }}>
              <textarea value={rewriteText} onChange={(e) => setRewriteText(e.target.value)} maxLength={500} rows={2} placeholder="Or say what to change: “use a pizza for the example”, “add a bar chart of the three speeds”…"
                className="w-full px-2 py-1.5 rounded-md border border-slate-300 text-sm text-slate-900 outline-none focus:border-violet-500" aria-label="What to change" />
              <button className="self-end px-3 py-1 rounded-md bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold disabled:opacity-40" disabled={!rewriteText.trim()}>Rewrite</button>
              <p className="text-xs text-slate-500">Ctrl+Z puts the old slide back.</p>
            </form>
          </div>
        )}
      </Menu>}
      <div className="flex-1" />
      {layer !== 'cover' && <>
      <div data-help="layers" className="inline-flex shrink-0 rounded-md border border-slate-300 overflow-hidden text-xs whitespace-nowrap" role="tablist" aria-label="Which version">
        <button role="tab" aria-selected={layer === 'main'} onClick={() => onLayer('main')}
          className={`px-3 py-1.5 ${layer === 'main' ? 'bg-slate-900 text-white font-semibold' : 'bg-white hover:bg-slate-100 text-slate-700'}`} title="The slide as learners first see it">Main</button>
        <button role="tab" aria-selected={layer === 'helper'} onClick={() => onLayer('helper')}
          className={`px-3 py-1.5 border-l border-slate-300 ${layer === 'helper' ? 'bg-slate-900 text-white font-semibold' : 'bg-white hover:bg-slate-100 text-slate-700'}`}
          title={`What this slide turns into when a learner says they're lost${helperState === 'ai' ? ' (drafted by the AI)' : helperState === 'none' ? ' (none yet)' : helperState === 'off' ? ' (switched off for this slide)' : ''}`}>
          Helper{(helperState === 'none' || helperState === 'off') && <span aria-hidden className="inline-block w-1.5 h-1.5 ml-1.5 rounded-full border border-current opacity-70 align-middle" />}
        </button>
      </div>
      {/* the morph preview: on either tab (was: only on the Helper tab) */}
      {helperState !== 'none' && helperState !== 'off' && (
        <button className={toolIcon} onClick={() => onMorph()} title="Preview the morph: the slide turning into its helper" aria-label="Preview the morph" data-morph-preview><Icon name="play" size={16} /></button>
      )}
      {layer === 'helper' && helperState !== 'none' && helperState !== 'off' && (
        <span className="flex items-center" data-helper-actions>
          <button className={`${toolIcon} !text-violet-800`} onClick={onAiHelper} title="Redo with AI: throw this helper away; the AI drafts a new one when you save" aria-label="Redo the helper with AI"><Icon name="sparkle" size={16} /></button>
          <button className={`${toolIcon} hover:!bg-red-50 hover:!text-red-700`} onClick={onNoHelper} title="No helper for this slide" aria-label="No helper for this slide"><Icon name="trash" size={16} /></button>
        </span>
      )}
      </>}
      <div className="flex-1" />
      {helper}
      {layer !== 'cover' && <span className="text-sm text-slate-600 whitespace-nowrap tabular-nums px-1" title={topic}><span className="hidden min-[1100px]:inline">Slide </span>{slideNumber} of {slideCount}</span>}
      <span className="w-px h-6 bg-slate-300 mx-1 hidden sm:block" />
      <button className={`${toolIcon} ${rightOpen ? '' : 'bg-slate-200'}`} onClick={() => onSide('right')} title={rightOpen ? 'Hide the side panel' : 'Show the side panel'} aria-label="Side panel" aria-pressed={rightOpen}><Icon name="panel-right" size={18} /></button>
    </div>
  );
}

/** The Chart menu's shapes: one button per shape, and an angle of any size (1 to 180 degrees) */
function ShapePicker({ onAdd }: { onAdd: (el: SlideElement) => void }) {
  const [deg, setDeg] = useState(45);
  return (
    <div data-shape-picker>
      <MenuHeading>Shapes</MenuHeading>
      <div className="grid grid-cols-2 gap-0.5">
        {SHAPES.map(([name]) => (
          <button key={name} role="menuitem" onClick={() => onAdd(shapeTemplate(name))} className="text-left px-2.5 py-1 rounded-md hover:bg-slate-100 capitalize">{name}</button>
        ))}
      </div>
      <div className="mt-1 flex items-center gap-1.5 px-2.5 py-1">
        <label className="text-slate-800" htmlFor="new-angle">Angle</label>
        <input id="new-angle" type="number" min={1} max={180} value={deg} onChange={(e) => setDeg(Math.max(1, Math.min(180, Math.round(Number(e.target.value)) || 1)))}
          onKeyDown={(e) => { if (e.key === 'Enter') onAdd(shapeTemplate('angle', deg)); }}
          className="w-16 rounded border border-slate-300 px-1.5 py-0.5 text-sm" aria-label="Degrees" />
        <span className="text-slate-500">°</span>
        <button role="menuitem" onClick={() => onAdd(shapeTemplate('angle', deg))} className="ml-auto rounded-md bg-slate-900 text-white px-2 py-0.5 text-xs hover:bg-slate-700">Add</button>
      </div>
    </div>
  );
}
