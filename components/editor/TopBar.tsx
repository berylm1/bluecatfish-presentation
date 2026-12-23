'use client';

import type { ReactNode } from 'react';
import Icon from '@/components/Icon';
import type { LessonInfo } from '@/lib/canvas/lessons';
import { LESSON_PARTS, type LessonPart } from './lessonParts';
import Menu, { MenuItem } from './Menu';
import { ghost, ghostIcon } from './ui';

/*
 * The editor's top bar, about the whole lesson. On the left: which lesson, what's left for the AI, undo, save, preview,
 * publish. Then the lesson's settings, a button each (lessonParts.ts). At the far right: the ⋯ menu.
 * (Was: the first group spread over the whole bar, with the settings behind one button.)
 */
export default function TopBar({ lessonId, lessons, onLesson, status, dirty, saving, saveState, canUndo, canRedo, onUndo, onRedo, onSave, onPreview, slideNumber, onPublish, part, onPart, more }: {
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
  more: ReactNode;
}) {
  return (
    <header className="flex items-start gap-1 px-3 py-1.5 shrink-0 bg-slate-900 text-white" data-editor-toolbar>
      <div className="flex-1 min-w-0 flex flex-wrap items-center gap-1">
        <select data-help="lesson" className="h-9 px-2 rounded-md bg-slate-800 border border-slate-600 text-sm font-semibold text-white w-48 max-[1380px]:w-36" value={lessonId} aria-label="Lesson"
          onChange={(e) => onLesson(e.target.value)}>
          {lessons.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}
          <option value="__new">+ New lesson…</option>
        </select>
        {status}
        <button data-help="undo" className={ghostIcon} onClick={onUndo} disabled={!canUndo} title="Undo (Ctrl+Z)" aria-label="Undo"><Icon name="undo" size={18} /></button>
        <button className={ghostIcon} onClick={onRedo} disabled={!canRedo} title="Redo (Ctrl+Shift+Z)" aria-label="Redo"><Icon name="redo" size={18} /></button>
        <button data-help="save" onClick={onSave} disabled={saving} title={`${saveState} (Ctrl+S)`}
          className={dirty ? 'h-9 px-2.5 rounded-md text-sm font-bold bg-white hover:bg-slate-200 text-slate-950 disabled:opacity-60 flex items-center gap-1.5' : ghost}>
          <Icon name="save" size={16} /> {saving ? 'Saving…' : 'Save'}
          {dirty && !saving && <span className="w-2 h-2 rounded-full bg-amber-500" aria-hidden />}
        </button>
        <Menu help="preview" className={ghost} label={<><Icon name="play" size={16} /> Preview</>} title="Preview: play the saved lesson in a new tab" width="w-56">
          {(close) => (
            <>
              <MenuItem onClick={() => { close(); onPreview(); }} hint="Opens in a new tab">From the start</MenuItem>
              <MenuItem onClick={() => { close(); onPreview(true); }} hint="Opens in a new tab">From slide {slideNumber}</MenuItem>
            </>
          )}
        </Menu>
        {/* (the one coloured button: the main thing to do) */}
        <button data-help="publish" className="h-9 px-4 rounded-md text-sm font-bold bg-cyan-400 hover:bg-cyan-300 text-slate-950" onClick={onPublish}>Publish</button>
        <span className="w-px h-6 bg-white/25 mx-1.5" aria-hidden />
        <div className="flex flex-wrap items-center gap-0.5" role="group" aria-label="Lesson settings" data-help="lesson-settings">
          {LESSON_PARTS.map((x) => (
            <button key={x.id} onClick={() => onPart(x.id)} aria-pressed={part === x.id} title={`${x.title}: ${x.about}`} aria-label={x.title} data-lesson-part={x.id}
              className={`${ghost} ${part === x.id ? '!bg-white !text-slate-950' : ''}`}>
              <Icon name={x.icon} size={16} className="min-[1160px]:hidden min-[1320px]:block" /> <span className="hidden min-[1160px]:inline">{x.name}</span>
            </button>
          ))}
        </div>
      </div>
      {more}
    </header>
  );
}
