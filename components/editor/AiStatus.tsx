'use client';

import { useEffect, useState } from 'react';
import Icon from '@/components/Icon';
import type { countTodo } from '@/lib/canvas/aiFields';
import { primary } from './ui';

/** "AI use so far" for a lesson (lib/usage.ts): what's been sent, written and spoken, with an estimate in dollars. Asked for when it's shown. */
function AiCost({ lesson }: { lesson: string }) {
  const [u, setU] = useState<{ calls: number; tokensIn: number; tokensOut: number; voiceChars: number; dollars: number } | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    fetch(`/api/editor/usage?lesson=${encodeURIComponent(lesson)}`).then((r) => r.json()).then((d) => { if (live) setU(d.usage ?? null); }).catch(() => { if (live) setU(null); });
    return () => { live = false; };
  }, [lesson]);
  const k = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)} million` : n >= 1000 ? `${Math.round(n / 1000)} thousand` : String(Math.round(n)));
  return (
    <div className="rounded-md bg-slate-50 border border-slate-200 px-2.5 py-2 text-xs text-slate-600" data-ai-cost>
      <div className="font-semibold text-slate-900">AI use so far for this lesson</div>
      {u === undefined ? 'Adding it up…' : !u || !u.calls ? 'Nothing counted yet (counting started with this version of the editor).' : (
        <>
          <div className="text-slate-900"><b className="text-sm">about ${u.dollars.toFixed(2)}</b> <span className="text-slate-500">(an estimate: your OpenAI bill is the real number)</span></div>
          <div>{k(u.calls)} requests · {k(u.tokensIn)} tokens read · {k(u.tokensOut)} written · {k(u.voiceChars)} characters spoken</div>
        </>
      )}
    </div>
  );
}

type Ai = { running: boolean; remaining: number; errors: string[] };

/** On the top bar, only while the AI works or when it had problems. (Was: always there, with a count of its own beside the review's.) */
export function AiChip({ ai, onOpen }: { ai: Ai; onOpen: () => void }) {
  if (!ai.running && !ai.errors.length) return null;
  return (
    <button onClick={onOpen} title={ai.errors.join('\n') || 'The AI is writing and recording: click to see what’s left'} data-ai-chip
      className={`h-8 px-2.5 rounded-full text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap ${ai.running ? 'bg-[#d3caee] text-violet-950' : 'bg-red-200 text-red-950'}`}>
      {ai.running
        ? <><Icon name="sparkle" size={14} /> <span className="hidden min-[1500px]:inline">Writing and recording…</span>{ai.remaining ? <b>{ai.remaining} left</b> : <span className="min-[1500px]:hidden">Writing…</span>}</>
        : <><Icon name="warning" size={14} /> <span className="hidden min-[1500px]:inline">The AI step had problems</span><span className="min-[1500px]:hidden">Problems</span></>}
    </button>
  );
}

/** In the review: what the AI still has to write or record, and what it has cost. Folded, unless it's at work */
export function AiPart({ lessonId, ai, todo, todoHere, open, onOpen, onSave }: {
  lessonId: string;
  ai: Ai;
  todo: ReturnType<typeof countTodo>;
  todoHere: number;
  open: boolean;
  onOpen: (open: boolean) => void;
  onSave: () => void;
}) {
  const rows: [number, string][] = [
    [todo.say, 'spoken words to write'], [todo.plain, 'simpler versions to write'], [todo.audio, 'voice clips to record'],
    [todo.helpers, 'extra-help slides to draft'], [todo.bank, 'topics that need class questions'], [todo.quiz, 'end-of-lesson quiz to write'],
    [todo.intros, 'topic introductions to write'], [todo.guesses, '“guess first” questions to write'], [todo.topics, 'slides that need a topic name'], [todo.captions, 'picture captions to write'],
    [todo.pointers, 'pictures that need laser-pointer marks'], [todo.answers, 'hands-on boxes whose answers need checking'],
    [todo.pictures, 'slides to look at for pictures'], [todo.order, 'story-order check'], [todo.concepts, 'idea map to draft'], [todo.ui, 'lesson buttons to translate'],
  ];
  const left = rows.filter(([n]) => n > 0);
  return (
    <div className="rounded-lg border border-slate-300 text-sm" data-help="ai-status" data-status-breakdown>
      <button className="w-full flex items-center gap-2 px-3 py-2 text-left text-slate-900" aria-expanded={open} onClick={() => onOpen(!open)}>
        <Icon name="sparkle" size={15} className="text-violet-700 shrink-0" />
        <span className="flex-1"><b>The AI’s part</b> · {ai.running ? 'working on it' : ai.errors.length ? 'had problems' : todoHere ? 'what’s left' : 'all done'}</span>
        <Icon name="chevron-down" size={14} className={`text-slate-600 ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="px-3 pb-3 flex flex-col gap-2 text-slate-800">
          {left.length > 0 && (
            <ul className="flex flex-col gap-1">
              {left.map(([n, what]) => <li key={what} className="flex gap-2"><span className="flex-1 first-letter:uppercase">{what}</span><b className="tabular-nums">{n}</b></li>)}
            </ul>
          )}
          {ai.errors.length > 0 && <ul className="text-xs text-red-700 list-disc pl-4">{ai.errors.slice(0, 5).map((e, i) => <li key={i}>{e}</li>)}</ul>}
          <p className="text-xs text-slate-600">The AI does these in the background each time you press Save. You can keep editing while it works.</p>
          <AiCost lesson={lessonId} />
          {todoHere > 0 && !ai.running && <button className={primary} onClick={onSave}>Save and start</button>}
        </div>
      )}
    </div>
  );
}
