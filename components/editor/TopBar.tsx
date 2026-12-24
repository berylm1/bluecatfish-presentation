'use client';

import type { ReactNode } from 'react';
import Icon from '@/components/Icon';
import type { LessonInfo } from '@/lib/canvas/lessons';
import { LESSON_PARTS, type LessonPart } from './lessonParts';
import Menu, { MenuItem } from './Menu';
import { ghost, ghostIcon } from './ui';

/*
 * The editor's top bar, about the whole lesson. On the left: which lesson, its settings (one menu of the six parts in
 * lessonParts.ts), undo. In the middle: the Ask box, the widest thing on it. On the right: what's left for the AI, save,
 * preview, publish, and the ⋯ menu. (Was: a button for each of the six settings, and the Ask box squeezed in the row below.)
 */
export default function TopBar({ lessonId, lessons, onLesson, status, dirty, saving, saveState, canUndo, canRedo, onUndo, onRedo, onSave, onPreview, slideNumber, onPublish, part, onPart, ask, more }: {
  lessonId: string;
  lessons: LessonInfo[];
  /** Another lesson, or '__new' */
  onLesson: (id: string) => void;
  status: ReactNode;
  dirty: boolean;
  saving: boolean;
  /** "Saved Dec 2 by …", "Unsaved changes…": on the Save button */
  saveState: string;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onSave: () => void;
  onPreview: (fromHere?: boolean) => void;
  slideNumber: number;
  onPublish: () => void;
  /** The lesson setting open in the side panel, if one is */
  part: LessonPart | null;
  onPart: (p: LessonPart) => void;
  /** The "ask the helper" box */
  ask: ReactNode;
  more: ReactNode;
}) {
  return (
    <header className="relative z-40 flex items-center gap-1 px-3 h-[54px] shrink-0 bg-slate-900 text-white" data-editor-toolbar>
      <select data-help="lesson" className="h-9 px-2 min-w-0 rounded-md bg-slate-800 border border-slate-600 text-sm font-semibold text-white w-44 max-[1380px]:w-32 shrink" value={lessonId} aria-label="Lesson"
        onChange={(e) => onLesson(e.target.value)}>
        {lessons.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}
        <option value="__new">+ New lesson…</option>
      </select>
      <Menu help="lesson-settings" className={`${ghost} ${part ? '!bg-white !text-slate-950' : ''}`} width="w-80" title="Settings for the whole lesson"
        label={<><Icon name="settings" size={16} /> <span className="hidden min-[1160px]:inline">Lesson settings</span> <Icon name="chevron-down" size={13} /></>}>
        {(close) => LESSON_PARTS.map((x) => (
          <button key={x.id} role="menuitem" data-lesson-part={x.id} aria-current={part === x.id || undefined} onClick={() => { close(); onPart(x.id); }}
            className={`flex items-start gap-2.5 text-left px-2.5 py-2 rounded-md text-slate-900 ${part === x.id ? 'bg-[#d5e6ef]' : 'hover:bg-slate-100'}`}>
            <Icon name={x.icon} size={17} className="mt-0.5 shrink-0 text-cyan-700" />
            <span className="min-w-0"><span className="block font-semibold">{x.name}</span><span className="block text-xs text-slate-600">{x.about}</span></span>
          </button>
        ))}
      </Menu>
      <button data-help="undo" className={ghostIcon} onClick={onUndo} disabled={!canUndo} title="Undo (Ctrl+Z)" aria-label="Undo"><Icon name="undo" size={18} /></button>
      <button className={ghostIcon} onClick={onRedo} disabled={!canRedo} title="Redo (Ctrl+Shift+Z)" aria-label="Redo"><Icon name="redo" size={18} /></button>
      <div className="flex-1 min-w-0 flex justify-center px-2">{ask}</div>
      {status}
      <button data-help="save" onClick={onSave} disabled={saving} title={`${saveState} (Ctrl+S)`} aria-label="Save"
        className={dirty ? 'h-9 px-2.5 rounded-md text-sm font-bold bg-white hover:bg-slate-200 text-slate-950 disabled:opacity-60 flex items-center gap-1.5' : ghost}>
        <Icon name="save" size={16} /> <span className="hidden min-[900px]:inline">{saving ? 'Saving…' : 'Save'}</span>
        {dirty && !saving && <span className="w-2 h-2 rounded-full bg-amber-500" aria-hidden />}
      </button>
      <Menu help="preview" className={ghost} label={<><Icon name="play" size={16} /> <span className="hidden min-[1060px]:inline">Preview</span></>} title="Preview: play the saved lesson in a new tab" width="w-56">
        {(close) => (
          <>
            <MenuItem onClick={() => { close(); onPreview(); }} hint="Opens in a new tab">From the start</MenuItem>
            <MenuItem onClick={() => { close(); onPreview(true); }} hint="Opens in a new tab">From slide {slideNumber}</MenuItem>
          </>
        )}
      </Menu>
      {/* (the one bright button: the main thing to do) */}
      <button data-help="publish" className="h-9 px-4 rounded-md text-sm font-bold bg-cyan-400 hover:bg-cyan-300 text-slate-950 ml-1" onClick={onPublish}>Publish</button>
      {more}
    </header>
  );
}
