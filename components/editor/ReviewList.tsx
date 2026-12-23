'use client';

import Icon from '@/components/Icon';

/** What's left to look at in a lesson (the Review tab's list, and what Publish asks about) */
export type PublishCheck = {
  warnings: number;
  repeats: number;                 // the free word match
  repeatsAi: 'none' | 'changed' | 'ok';   // the AI repeat check: never run / the lesson changed since / up to date
  factsToCheck: number;            // slides never fact-checked, or changed since
  factsOpen: { bad: number; missing: number };   // / not marked fine, on checked slides
  pictures: number;                // pictures without a description
  answers: { flagged: number; fixed: number; unchecked: number };   // hands-on answer keys: not backed up by the knowledge base / fixed by the AI, not looked at / not checked yet
  orderMoves: number;              // story-order moves suggested, not made or skipped
};

/** Everything to look at before publishing, one line each: what's fine, and what isn't (click: go to it) */
export default function ReviewList({ check: r, longDashes, todoHere, on }: {
  check: PublishCheck;
  longDashes: number;
  /** Still to write or record */
  todoHere: number;
  /** What each line does */
  on: Record<'warnings' | 'describe' | 'answers' | 'facts' | 'checkFacts' | 'order' | 'repeats' | 'checkRepeats' | 'dashes' | 'save', () => void>;
}) {
  const rows: [tone: 'ok' | 'warn' | 'bad', text: string, act?: () => void][] = [
    r.warnings ? ['warn', `${r.warnings} layout warning${r.warnings === 1 ? '' : 's'} on the slides`, on.warnings] : ['ok', 'No layout warnings'],
    r.pictures ? ['warn', `${r.pictures} picture${r.pictures === 1 ? '' : 's'} without a description`, on.describe] : ['ok', 'Every picture has a description'],
    r.answers.flagged ? ['bad', `${r.answers.flagged} hands-on box${r.answers.flagged === 1 ? '' : 'es'} with answers to check`, on.answers] : r.answers.unchecked ? ['warn', `${r.answers.unchecked} hands-on box${r.answers.unchecked === 1 ? '' : 'es'} not checked yet (checked when you save)`] : ['ok', 'Hands-on answers checked'],
    r.factsOpen.bad || r.factsOpen.missing ? [r.factsOpen.bad ? 'bad' : 'warn', `${r.factsOpen.bad + r.factsOpen.missing} fact${r.factsOpen.bad + r.factsOpen.missing === 1 ? '' : 's'} the sources don’t back up`, on.facts] : r.factsToCheck ? ['warn', `${r.factsToCheck} slide${r.factsToCheck === 1 ? '' : 's'} not fact-checked since ${r.factsToCheck === 1 ? 'it' : 'they'} changed`, on.checkFacts] : ['ok', 'Facts checked on every slide'],
    r.orderMoves ? ['warn', `${r.orderMoves} suggested move${r.orderMoves === 1 ? '' : 's'} for the story order`, on.order] : ['ok', 'Slides are in story order'],
    r.repeats ? ['warn', `${r.repeats} possible repeat${r.repeats === 1 ? '' : 's'} across topics`, on.repeats] : r.repeatsAi !== 'ok' ? ['warn', r.repeatsAi === 'none' ? 'Not checked for repeats with the AI yet' : 'Changed since the last AI repeat check', on.checkRepeats] : ['ok', 'No repeats found'],
    longDashes ? ['warn', `${longDashes} long dash${longDashes === 1 ? '' : 'es'} in the words (click to remove)`, on.dashes] : ['ok', 'No long dashes'],
    todoHere ? ['warn', `${todoHere} to write or record (click to save and start)`, on.save] : ['ok', 'Words and audio ready'],
  ];
  const left = rows.filter(([t]) => t !== 'ok').length;
  return (
    <div className="rounded-lg border border-slate-300 overflow-hidden" data-review-list>
      <div className={`px-3 py-2 text-sm font-bold ${left ? 'bg-amber-50 text-amber-950' : 'bg-emerald-50 text-emerald-900'}`}>{left ? `${left} thing${left === 1 ? '' : 's'} to look at before publishing` : 'Ready to publish'}</div>
      <ul className="divide-y divide-slate-200 text-sm">
        {rows.map(([tone, text, act]) => (
          <li key={text}>
            <button disabled={!act} onClick={act} className={`w-full flex items-center gap-2 px-3 py-1.5 text-left ${act ? 'hover:bg-slate-50' : 'cursor-default'}`}>
              <span className={`w-5 h-5 shrink-0 rounded-full flex items-center justify-center ${tone === 'ok' ? 'bg-emerald-100 text-emerald-700' : tone === 'warn' ? 'bg-amber-400 text-slate-900' : 'bg-red-500 text-white'}`}><Icon name={tone === 'ok' ? 'check-mark' : 'warning'} size={12} /></span>
              <span className={`flex-1 ${tone === 'ok' ? 'text-slate-500' : 'text-slate-900 font-medium'}`}>{text}</span>
              {act && <Icon name="chevron-right" size={14} className="text-slate-400" />}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
