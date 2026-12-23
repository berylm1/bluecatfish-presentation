'use client';

import { useEffect, useState } from 'react';
import Icon from '@/components/Icon';
import type { countTodo } from '@/lib/canvas/aiFields';
import Menu from './Menu';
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

/** What the AI still has to write or record: the number, and (click) what it's made of */
export default function AiStatus({ lessonId, ai, todo, todoHere, missingDescriptions, onDescribeAll, onSave }: {
  lessonId: string;
  ai: { running: boolean; remaining: number; errors: string[] };
  todo: ReturnType<typeof countTodo>;
  todoHere: number;
  missingDescriptions: number;
  onDescribeAll: () => void;
  onSave: () => void;
}) {
  return (
    <Menu help="ai-status" width="w-80" title={ai.errors.join('\n') || 'What the AI fills in when you save: click to see it'}
      className={`h-9 px-3 rounded-full text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap ${ai.running ? 'bg-violet-500 text-white' : ai.errors.length ? 'bg-red-500 text-white' : todoHere ? 'bg-amber-400 text-slate-950' : 'bg-white/10 text-emerald-300'}`}
      label={ai.running
        ? <><Icon name="sparkle" size={14} /> <span className="hidden min-[1720px]:inline">Writing and recording…</span>{ai.remaining ? <b>{ai.remaining} left</b> : null}</>
        : ai.errors.length
          ? <><Icon name="warning" size={14} /> <span className="hidden min-[1720px]:inline">The AI step had problems</span><span className="min-[1720px]:hidden">Problems</span></>
          : todoHere
            ? <><b className="text-sm">{todoHere}</b> <span className="hidden min-[1720px]:inline">to write or record</span><span className="min-[1720px]:hidden">to do</span></>
            : <><Icon name="check-mark" size={14} /> <span className="hidden min-[1720px]:inline">Words and audio ready</span><span className="min-[1720px]:hidden">Ready</span></>}>
      {(close) => {
        const rows: [number, string][] = [
          [todo.say, 'spoken words to write'], [todo.plain, 'simpler versions to write'], [todo.audio, 'voice clips to record'],
          [todo.helpers, 'helper slides to draft'], [todo.bank, 'topics that need class questions'], [todo.quiz, 'end-of-lesson quiz to write'],
          [todo.intros, 'topic introductions to write'], [todo.topics, 'slides that need a topic name'], [todo.captions, 'picture captions to write'],
          [todo.pointers, 'pictures that need laser-pointer marks'], [todo.answers, 'hands-on boxes whose answers need checking'],
          [todo.pictures, 'slides to look at for pictures'], [todo.order, 'story-order check'], [todo.concepts, 'idea map to draft'], [todo.ui, 'lesson buttons to translate'],
        ];
        const open = rows.filter(([n]) => n > 0);
        return (
          <div className="p-2 text-slate-800 flex flex-col gap-2" data-status-breakdown>
            <div className="font-bold text-slate-900">{ai.running ? 'The AI is working' : todoHere ? `${todoHere} to write or record` : 'Nothing left to write or record'}</div>
            {open.length > 0 && (
              <ul className="flex flex-col gap-1">
                {open.map(([n, what]) => <li key={what} className="flex gap-2"><b className="w-7 text-right tabular-nums">{n}</b><span>{what}</span></li>)}
              </ul>
            )}
            {ai.errors.length > 0 && <ul className="text-xs text-red-700 list-disc pl-4">{ai.errors.slice(0, 5).map((e, i) => <li key={i}>{e}</li>)}</ul>}
            {missingDescriptions > 0 && (
              <button data-help="describe-all" className="text-left text-xs px-2 py-1.5 rounded-md bg-amber-50 text-amber-950 border border-amber-300 hover:bg-amber-100"
                onClick={() => { close(); onDescribeAll(); }}>
                {missingDescriptions} picture{missingDescriptions === 1 ? ' has' : 's have'} no description. <b>Describe {missingDescriptions === 1 ? 'it' : 'them'} with the AI</b>
              </button>
            )}
            <p className="text-xs text-slate-500">The AI does these in the background each time you press Save. You can keep editing while it works.</p>
            <AiCost lesson={lessonId} />
            {todoHere > 0 && !ai.running && <button className={primary} onClick={() => { close(); onSave(); }}>Save and start</button>}
          </div>
        );
      }}
    </Menu>
  );
}
