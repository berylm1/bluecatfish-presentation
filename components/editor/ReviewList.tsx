'use client';

import Icon from '@/components/Icon';
import { small } from './ui';

/** What's left to look at in a lesson (the Review list, and what Publish asks about) */
export type PublishCheck = {
  warnings: number;
  repeats: number;                 // the free word match
  repeatsAi: 'none' | 'changed' | 'ok';   // the AI repeat check: never run / the lesson changed since / up to date
  factsToCheck: number;            // slides never fact-checked, or changed since
  factsOpen: { bad: number; missing: number };   // / not marked fine, on checked slides
  pictures: number;                // pictures without a description
  answers: { flagged: number; fixed: number; unchecked: number };   // hands-on answer keys: not backed up by the knowledge base / fixed by the AI, not looked at / not checked yet
  emptyAnswers: number;            // class questions whose answer only says the question again
  orderMoves: number;              // story-order moves suggested, not made or skipped
  pictureIdeas: number;            // slides the AI has a picture for, not added or skipped
};

/** What each line does */
type On = Record<'warnings' | 'describe' | 'answers' | 'emptyAnswers' | 'facts' | 'checkFacts' | 'order' | 'pictures' | 'repeats' | 'checkRepeats' | 'dashes' | 'save', () => void>;
type Look = { check: PublishCheck; longDashes: number; /** Still to write or record */ todoHere: number };

/** One line. With a word at the end, the line does something (that word is its button); without, it goes to the thing */
type Row = [tone: 'ok' | 'warn' | 'bad', text: string, act?: () => void, does?: string];

const rowsOf = ({ check: r, longDashes, todoHere }: Look, on: Partial<On>): Row[] => [
  r.warnings ? ['warn', `${r.warnings} layout warning${r.warnings === 1 ? '' : 's'} on the slides`, on.warnings] : ['ok', 'No layout warnings'],
  r.pictures ? ['warn', `${r.pictures} picture${r.pictures === 1 ? '' : 's'} without a description`, on.describe, 'Describe'] : ['ok', 'Every picture has a description'],
  r.answers.flagged ? ['bad', `${r.answers.flagged} hands-on box${r.answers.flagged === 1 ? '' : 'es'} with answers to check`, on.answers] : r.answers.unchecked ? ['warn', `${r.answers.unchecked} hands-on box${r.answers.unchecked === 1 ? '' : 'es'} not checked yet (checked when you save)`] : ['ok', 'Hands-on answers checked'],
  r.factsOpen.bad || r.factsOpen.missing ? [r.factsOpen.bad ? 'bad' : 'warn', `${r.factsOpen.bad + r.factsOpen.missing} fact${r.factsOpen.bad + r.factsOpen.missing === 1 ? '' : 's'} the sources don’t back up`, on.facts] : r.factsToCheck ? ['warn', `${r.factsToCheck} slide${r.factsToCheck === 1 ? '' : 's'} not fact-checked since ${r.factsToCheck === 1 ? 'it' : 'they'} changed`, on.checkFacts, 'Check'] : ['ok', 'Facts checked on every slide'],
  ...(r.pictureIdeas ? [['warn', `${r.pictureIdeas} slide${r.pictureIdeas === 1 ? '' : 's'} the AI has a picture for`, on.pictures] as Row] : []),
  ...(r.emptyAnswers ? [['warn', `${r.emptyAnswers} class question${r.emptyAnswers === 1 ? ' has an answer that only says the question' : 's have answers that only say the question'} again`, on.emptyAnswers] as Row] : []),
  r.orderMoves ? ['warn', `${r.orderMoves} suggested move${r.orderMoves === 1 ? '' : 's'} for the story order`, on.order] : ['ok', 'Slides are in story order'],
  r.repeats ? ['warn', `${r.repeats} possible repeat${r.repeats === 1 ? '' : 's'} across topics`, on.repeats] : r.repeatsAi !== 'ok' ? ['warn', r.repeatsAi === 'none' ? 'Not checked yet for things said twice' : 'Not checked for things said twice since it changed', on.checkRepeats, 'Check'] : ['ok', 'No repeats found'],
  longDashes ? ['warn', `${longDashes} long dash${longDashes === 1 ? '' : 'es'} in the words`, on.dashes, 'Remove'] : ['ok', 'No long dashes'],
  todoHere ? ['warn', `${todoHere} job${todoHere === 1 ? '' : 's'} left for the AI`, on.save, 'Save and start'] : ['ok', 'Words and audio ready'],
];

/** How many of the lines need a look: the number on the Review button, and at the top of the list */
export const toLookAt = (look: Look) => rowsOf(look, {}).filter(([t]) => t !== 'ok').length;

/** Everything to look at before publishing, one line each: what's fine, and what isn't (click: go to it) */
export default function ReviewList({ on, ...look }: Look & { on: On }) {
  // (what needs a look first, then what's fine)
  const rows = rowsOf(look, on).sort((a, b) => Number(a[0] === 'ok') - Number(b[0] === 'ok'));
  const left = toLookAt(look);
  return (
    <div className="rounded-lg border border-slate-300 overflow-hidden" data-review-list>
      <div className={`px-3 py-2 text-sm font-bold ${left ? 'bg-amber-50 text-amber-950' : 'bg-emerald-50 text-emerald-900'}`}>{left ? `${left} thing${left === 1 ? '' : 's'} to look at before publishing` : 'Ready to publish'}</div>
      <ul className="divide-y divide-slate-200 text-sm">
        {rows.map(([tone, text, act, does]) => {
          const line = (
            <>
              <span className={`w-5 h-5 shrink-0 rounded-full flex items-center justify-center ${tone === 'ok' ? 'bg-emerald-100 text-emerald-700' : tone === 'warn' ? 'bg-amber-300 text-slate-900' : 'bg-red-600 text-white'}`}><Icon name={tone === 'ok' ? 'check-mark' : 'warning'} size={12} /></span>
              <span className={`flex-1 ${tone === 'ok' ? 'text-slate-600' : 'text-slate-900 font-medium'}`}>{text}</span>
            </>
          );
          return (
            <li key={text} data-help={does === 'Describe' ? 'describe-all' : undefined}>
              {act && !does
                ? <button onClick={act} className="w-full flex items-center gap-2 px-3 py-1.5 text-left hover:bg-slate-50">{line}<Icon name="chevron-right" size={14} className="text-slate-600" /></button>
                : <div className="flex items-center gap-2 px-3 py-1.5">{line}{act && <button onClick={act} className={`${small} shrink-0`}>{does}</button>}</div>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
