'use client';

import Icon from '@/components/Icon';
import { DEFAULT_LESSON, type LessonInfo } from '@/lib/canvas/lessons';
import { STUDY_LESSON, STUDY_SOURCE } from '@/lib/study/content';
import Menu, { MenuHeading, MenuItem } from './Menu';
import { ghostIcon } from './ui';

/** The ⋯ menu at the end of the top bar: everything else about the lesson, and the other editor pages */
export default function MoreMenu({ lessonId, lessons, editorName, dirty, published, closed, heat, heatLoading, pdfProgress, autosave, on }: {
  lessonId: string;
  lessons: LessonInfo[];
  /** Who unlocked the editor */
  editorName: string | null;
  dirty: boolean;
  published: boolean;
  /** Taken off the site */
  closed: boolean;
  /** The learner stats are showing */
  heat: boolean;
  heatLoading: boolean;
  pdfProgress: string | null;
  autosave: boolean;
  /** What each choice does */
  on: Record<'share' | 'stats' | 'pdf' | 'saved' | 'reopen' | 'takeDown' | 'startFromAi' | 'pull' | 'autosave' | 'lock' | 'remove', () => void> & { copy: (translate: boolean) => void };
}) {
  return (
    <Menu help="more" className={`${ghostIcon} ${heat ? '!bg-white !text-slate-950' : ''}`} title="More" label={pdfProgress ? <span className="text-xs">{pdfProgress}</span> : <><Icon name="more" size={24} className="-my-1" />More</>} width="w-72">
      {(close) => (
        <>
          <MenuHeading>This lesson</MenuHeading>
          <MenuItem onClick={() => { close(); on.share(); }} hint="The lesson’s link, and a QR code for phones">Share with learners…</MenuItem>
          <MenuItem onClick={() => { close(); on.stats(); }} disabled={heatLoading}
            hint="Puzzled faces, “I’m lost”, simpler please… on each slide, for the last 30 days">
            How learners did{heat ? ' (showing: click to hide)' : ''}
          </MenuItem>
          <MenuItem onClick={() => { close(); on.pdf(); }} disabled={pdfProgress !== null} hint="Teacher script, handout, narration or a worksheet to print">Download as a PDF…</MenuItem>
          <MenuItem onClick={() => { close(); on.saved(); }} hint="Versions saved when they were published: copy a slide back, or go back to one">Saved versions…</MenuItem>
          {closed
            ? <MenuItem onClick={() => { close(); on.reopen(); }} hint="Learners can open it again (the AI-made version until you publish)">Put it back on the site</MenuItem>
            : (published || !/^blue-catfish/.test(lessonId)) && <MenuItem onClick={() => { close(); on.takeDown(); }} hint="Off the Presentations page, or back to the AI-made version. The draft stays">Take this lesson down…</MenuItem>}
          <MenuItem onClick={() => { close(); on.startFromAi(); }} hint="Replace this draft with an AI-made deck">Start from AI…</MenuItem>
          {lessonId === STUDY_LESSON && (
            <MenuItem onClick={() => { close(); on.pull(); }} hint={`Bring changed or new slides across from “${lessons.find((l) => l.id === STUDY_SOURCE)?.title ?? STUDY_SOURCE}”, one by one`}>Pull from the original…</MenuItem>
          )}
          <MenuItem onClick={() => { close(); if (!dirty || window.confirm('The copy is made from the draft as last saved, so your unsaved changes won’t be in it. Go on?')) on.copy(false); }} hint="A new lesson with the same slides, to change freely">Duplicate this lesson…</MenuItem>
          <MenuItem onClick={() => { close(); if (!dirty || window.confirm('The copy is made from the draft as last saved, so your unsaved changes won’t be in it. Go on?')) on.copy(true); }} hint="A copy with every word in another language">Translate a copy…</MenuItem>
          <MenuItem onClick={on.autosave} hint="Keeps your changes a little after you stop editing. The AI still waits for Save">Autosave: {autosave ? 'on' : 'off'}</MenuItem>
          <MenuHeading>Other pages (new tab)</MenuHeading>
          <MenuItem onClick={() => { close(); window.open(`/lessonReview?lesson=${encodeURIComponent(lessonId)}&preview=1`, '_blank', 'noopener'); }}>Lesson review, to read or print</MenuItem>
          <MenuItem onClick={() => { close(); window.open('/textIngest', '_blank', 'noopener'); }}>Add source text to a knowledge base</MenuItem>
          <MenuItem onClick={() => { close(); window.open('/studyResults', '_blank', 'noopener'); }}>Study: static vs adaptive</MenuItem>
          <MenuItem onClick={() => { close(); window.open('/studyResults/classmates', '_blank', 'noopener'); }}>Study: classmates</MenuItem>
          <MenuItem onClick={() => { close(); window.open('/lessonBackup', '_blank', 'noopener'); }}>Lesson backup</MenuItem>
          <MenuHeading>{editorName ? `Unlocked as ${editorName}` : 'Editor'}</MenuHeading>
          <MenuItem onClick={() => { close(); on.lock(); }}>Lock the editor</MenuItem>
          {lessonId !== DEFAULT_LESSON.id && (
            <MenuItem danger onClick={() => { close(); on.remove(); }}>Delete this lesson…</MenuItem>
          )}
        </>
      )}
    </Menu>
  );
}
