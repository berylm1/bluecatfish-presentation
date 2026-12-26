'use client';

import { useRef, useState } from 'react';
import type { Deck, DeckQuiz } from '@/lib/canvas/types';
import { MARINE_PICTURE, profileOf, teacherPicture, usesMath, featureOn, type LessonFeature, type LessonProfile } from '@/lib/canvas/profile';
import { TEACHER_VOICES, TTS_VOICE } from '@/lib/voice';
import { lessonText } from '@/lib/canvas/lessonText';
import { SHOW_LEARN_MORE } from '@/lib/settings';
import GrowText from './GrowText';
import LessonEnding from './LessonEnding';
import { hint, input, label, small } from './ui';
import type { LessonPart } from './lessonParts';

/*
 * The lesson's settings, one part at a time (lessonParts.ts; its button in the top bar picks it): the lesson's
 * profile (lib/canvas/profile.ts), as type-ins. Each shows what the lesson
 * goes by now (for the blue catfish lesson: what it always had); a change is saved with the deck. The AI's
 * instructions use it when you save (who the teacher is, what it's about, the ages…), and the lesson uses it
 * (the teacher's name, the family card, the sources page).
 */

/** A list of short texts (goals, family things): one box each, add and take out */
function TextList({ items, onChange, add, max, placeholder }: { items: string[]; onChange: (v: string[]) => void; add: string; max: number; placeholder: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      {items.map((t, i) => (
        <div key={i} className="flex gap-1 items-start">
          <span className="text-xs text-slate-500 w-4 pt-2.5 text-right">{i + 1}</span>
          <GrowText minRows={1} value={t} placeholder={placeholder} aria-label={`${add}: ${i + 1}`}
            onChange={(e) => onChange(items.map((x, j) => (j === i ? e.target.value : x)))} />
          <button className="text-slate-500 hover:text-red-600 pt-1.5" title="Take this out" aria-label="Take this out" onClick={() => onChange(items.filter((_, j) => j !== i))}>✕</button>
        </div>
      ))}
      {items.length < max && <button className={`${small} self-start`} onClick={() => onChange([...items, ''])}>＋ {add}</button>}
    </div>
  );
}

/** The teacher's picture: Professor Marine's, one of the lesson's own pictures, a link, or none (their initials) */
function TeacherPicture({ lesson, name, value, onPick }: { lesson: string; name: string; value: string; onPick: (src: string) => void }) {
  const [library, setLibrary] = useState<{ url: string; description?: string }[] | null>(null);
  const [open, setOpen] = useState(false);
  const initials = name.split(/\s+/).filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || 'T';
  const showLibrary = () => {
    setOpen((v) => !v);
    if (!library) fetch(`/api/editor/images?lesson=${encodeURIComponent(lesson)}`).then((r) => r.json()).then((d) => setLibrary(d.images ?? [])).catch(() => setLibrary([]));
  };
  return (
    <div data-teacher-picture>
      <div className="flex items-center gap-2">
        <span className="w-11 h-11 rounded-full bg-cyan-700 text-white font-bold flex items-center justify-center overflow-hidden shrink-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {value ? <img src={value} alt="" className="w-full h-full object-cover" /> : initials}
        </span>
        <div className="flex flex-wrap gap-1">
          <button className={small} onClick={() => onPick(MARINE_PICTURE)}>Professor Marine’s</button>
          <button className={small} onClick={showLibrary}>{open ? 'Hide the pictures' : 'One of the lesson’s pictures'}</button>
          <button className={small} onClick={() => onPick('')}>None (initials)</button>
        </div>
      </div>
      {open && (
        <div className="mt-2 grid grid-cols-6 gap-1 max-h-40 overflow-y-auto">
          {library === null ? <span className="col-span-6 text-xs text-slate-500">Loading…</span>
            : library.length === 0 ? <span className="col-span-6 text-xs text-slate-500">This lesson has no pictures yet (“Add to a knowledge base”, under More, puts them in).</span>
            : library.slice(0, 48).map((im) => (
              <button key={im.url} title={im.description} onClick={() => { onPick(im.url); setOpen(false); }} className={`aspect-square rounded overflow-hidden border ${value === im.url ? 'border-cyan-500 ring-2 ring-slate-400' : 'border-slate-200'}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={im.url} alt={im.description ?? ''} className="w-full h-full object-cover" loading="lazy" />
              </button>
            ))}
        </div>
      )}
      <input className={`${input} mt-2`} value={value} maxLength={500} placeholder="…or paste a picture’s link (https://…)" onChange={(e) => onPick(e.target.value.trim())} />
    </div>
  );
}

/** "Hear it": a line in the picked voice (spoken live, /api/tts) */
function HearVoice({ voice, name }: { voice: string; name: string }) {
  const [busy, setBusy] = useState(false);
  const audio = useRef<HTMLAudioElement | null>(null);
  const hear = async () => {
    audio.current?.pause();
    setBusy(true);
    try {
      const res = await fetch('/api/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: `Hey! I'm ${name}. Ready to learn something new today?`, voice }), signal: AbortSignal.timeout(20000) });
      if (res.ok) { audio.current = new Audio(URL.createObjectURL(await res.blob())); void audio.current.play().catch(() => {}); }
    } catch { /* (no sound: nothing to do) */ } finally { setBusy(false); }
  };
  return <button className={`${small} whitespace-nowrap shrink-0`} disabled={busy} onClick={hear}>{busy ? '…' : '▶ Hear it'}</button>;
}

export default function LessonPanel({ deck, part, onChange, onRecap, onQuiz }: {
  deck: Deck;
  part: LessonPart;
  /** The profile's new values (the whole profile is saved with the deck) */
  onChange: (p: LessonProfile, group: string) => void;
  /** The recap and the quiz at the end (kept with the deck, not the profile) */
  onRecap: (text: string) => void;
  onQuiz: (change: (quiz: DeckQuiz | undefined) => DeckQuiz | undefined) => void;
}) {
  const p = profileOf(deck);
  const set = <K extends keyof LessonProfile>(k: K, v: LessonProfile[K]) => onChange({ ...p, [k]: v }, `profile:${String(k)}`);
  const setTeacher = (k: keyof LessonProfile['teacher'], v: string) => onChange({ ...p, teacher: { ...p.teacher, [k]: v } }, `profile:teacher:${k}`);
  // Suggest: the AI fills a setting in from the lesson's slides (/api/editor/suggest). Undo (Ctrl+Z) takes it back.
  type Suggestable = 'pitch' | 'priorKnowledge' | 'goals' | 'familyThings' | 'practical' | 'jokesAt';
  const [suggesting, setSuggesting] = useState<Suggestable | null>(null);
  const [suggestError, setSuggestError] = useState<{ field: Suggestable; text: string } | null>(null);
  const suggest = async (field: Suggestable) => {
    if (suggesting) return;
    setSuggesting(field); setSuggestError(null);
    try {
      const res = await fetch('/api/editor/suggest', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lesson: deck.lessonId, field, profile: p, text: lessonText(deck, 9000) }), signal: AbortSignal.timeout(60000) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || d.error || d.value === undefined) throw new Error(d.error ?? `It didn’t work (${res.status})`);
      onChange({ ...p, [field]: d.value }, `profile:${field}:suggested`);
    } catch (e) {
      setSuggestError({ field, text: e instanceof Error ? e.message : String(e) });
    } finally {
      setSuggesting(null);
    }
  };
  /** A setting's name with its Suggest button */
  const withSuggest = (field: Suggestable, name: string) => (
    <div className="flex items-baseline justify-between gap-2">
      <span className={label}>{name}</span>
      <button className="text-xs font-semibold text-violet-700 hover:text-violet-900 disabled:opacity-50 whitespace-nowrap" data-suggest={field} disabled={!!suggesting}
        title="The AI writes this from the lesson’s slides. Ctrl+Z takes it back." onClick={() => void suggest(field)}>
        {suggesting === field ? 'Thinking…' : 'Suggest'}
      </button>
    </div>
  );
  const suggestNote = (field: Suggestable) => suggestError?.field === field && <p className="text-xs text-red-600 mt-0.5">{suggestError.text}</p>;
  // A newer part of the lesson page, switched for this lesson: automatic (on; off for Blue Catfish), on or off
  const feature = (f: LessonFeature, name: string, about: string) => (
    <Field name={name} note={about}>
      <select className={input} value={p[f] === undefined ? 'auto' : p[f] ? 'on' : 'off'} aria-label={name} data-feature={f}
        onChange={(e) => onChange({ ...p, [f]: e.target.value === 'auto' ? undefined : e.target.value === 'on' }, `profile:${f}`)}>
        <option value="auto">Automatic ({featureOn({}, f, deck.lessonId) ? 'on' : 'off for Blue Catfish'})</option>
        <option value="on">On</option>
        <option value="off">Off</option>
      </select>
    </Field>
  );
  return (
    <div className="min-h-full flex flex-col gap-4 text-sm text-slate-700" data-lesson-panel data-part={part}>
      {part === 'basics' && (
        <>
          <Field name="Title"><input className={input} value={p.title} maxLength={120} aria-label="Title" onChange={(e) => set('title', e.target.value)} /></Field>
          <div className="flex flex-col">
            {withSuggest('pitch', 'In one line')}
            <GrowText fill={false} minRows={2} value={p.pitch} maxLength={300} aria-label="In one line" placeholder="A short, hands-on lesson about…" onChange={(e) => set('pitch', e.target.value)} />
            {suggestNote('pitch')}
          </div>
          <Field name="Subject" note={`The teacher is “a fun ${p.subject || '…'} teacher”.`}>
            <input className={input} value={p.subject} maxLength={60} aria-label="Subject" placeholder="science, math, history…" onChange={(e) => set('subject', e.target.value)} />
          </Field>
          <div className="flex flex-col">
            <span className={label}>What it’s about</span>
            <GrowText fill={false} minRows={1} value={p.about} maxLength={200} aria-label="What it’s about" onChange={(e) => set('about', e.target.value.replace(/\n/g, ' '))} />
            <p className={hint}>As it reads in “a class about {p.about || '…'}”.</p>
          </div>
          <p className={hint}>The AI goes by these when you save.{!deck.profile && ' Shown: this lesson’s defaults (nothing changed yet).'}</p>
        </>
      )}

      {part === 'who' && (
        <>
          <div>
            <span className={label}>Ages</span>
            <div className="flex items-center gap-2">
              <input className={`${input} !w-20`} type="number" min={4} max={99} value={p.ageMin} onChange={(e) => set('ageMin', Number(e.target.value) || p.ageMin)} aria-label="Youngest" />
              <span className="text-sm text-slate-600">to</span>
              <input className={`${input} !w-20`} type="number" min={4} max={99} value={p.ageMax} onChange={(e) => set('ageMax', Number(e.target.value) || p.ageMax)} aria-label="Oldest" />
            </div>
          </div>
          <Field name="Language"><input className={input} value={p.language} maxLength={40} aria-label="Language" onChange={(e) => set('language', e.target.value)} /></Field>
          <div className="flex flex-col">
            {withSuggest('priorKnowledge', 'What they already know')}
            <GrowText fill={false} minRows={2} value={p.priorKnowledge} maxLength={400} aria-label="What they already know" onChange={(e) => set('priorKnowledge', e.target.value)} />
            {suggestNote('priorKnowledge')}
          </div>
          <div>
            {withSuggest('goals', 'Goals: by the end, they can…')}
            <TextList items={p.goals} onChange={(v) => set('goals', v)} add="Add a goal" max={8} placeholder="Explain why…" />
            {suggestNote('goals')}
          </div>
        </>
      )}

      {part === 'made' && (
        <>
          <Field name="Facts come from">
            <select className={input} value={p.sourceMode} aria-label="Facts come from" onChange={(e) => set('sourceMode', e.target.value as LessonProfile['sourceMode'])}>
              <option value="sources">Only the lesson’s sources</option>
              <option value="sources-first">The sources first, general knowledge for the rest</option>
              <option value="general">General knowledge (math, skills…)</option>
            </select>
          </Field>
          <Field name="The sections come from">
            <select className={input} value={p.structure} aria-label="The sections come from" onChange={(e) => set('structure', e.target.value as LessonProfile['structure'])}>
              <option value="sources">The source material</option>
              <option value="goals">The goals</option>
              <option value="mine">I write them</option>
            </select>
          </Field>
          <Field name="Knowledge bases it searches" note="Its sources and pictures (“Add to a knowledge base”, under More, puts new ones in). Pictures in “shared” are offered to every lesson.">
            <KnowledgeBases value={p.knowledgeBases} onChange={(v) => set('knowledgeBases', v)} />
          </Field>
          <Field name="Math on the slides" note="On: a fraction typed 3/4 is shown stacked, x^2 raised, and the AI can draw number lines, fraction bars, graphs and worked examples.">
            <select className={input} value={p.mathText === undefined ? 'auto' : p.mathText ? 'on' : 'off'} aria-label="Math on the slides"
              onChange={(e) => onChange({ ...p, mathText: e.target.value === 'auto' ? undefined : e.target.value === 'on' }, 'profile:mathText')}>
              <option value="auto">Automatic ({usesMath({ ...p, mathText: undefined }) ? 'on: this is a math lesson' : 'off: not a math lesson'})</option>
              <option value="on">On</option>
              <option value="off">Off</option>
            </select>
          </Field>
          <Field name="About how long (minutes)">
            <input className={`${input} !w-24`} type="number" min={3} max={120} value={p.targetMinutes} aria-label="Minutes" onChange={(e) => set('targetMinutes', Number(e.target.value) || p.targetMinutes)} />
          </Field>
        </>
      )}

      {part === 'teacher' && (
        <>
          <Field name="Teacher’s name">
            <input className={input} value={p.teacher.name} maxLength={60} aria-label="Teacher’s name" onChange={(e) => {
              // (a sign-off that was the old name's own, "Marine out!", follows the new name)
              const was = `${p.teacher.name.trim().split(/\s+/).pop()} out!`, next = e.target.value.trim().split(/\s+/).pop();
              onChange({ ...p, teacher: { ...p.teacher, name: e.target.value, ...(p.teacher.signOff === was && next ? { signOff: `${next} out!` } : {}) } }, 'profile:teacher:name');
            }} />
          </Field>
          <Field name="Sign-off at the end">
            <input className={input} value={p.teacher.signOff} maxLength={60} aria-label="Sign-off" placeholder="Marine out!" onChange={(e) => setTeacher('signOff', e.target.value)} />
          </Field>
          <Field name="Teacher’s picture" note="Shown in the class chat, next to what the teacher says.">
            <TeacherPicture lesson={deck.lessonId} name={p.teacher.name} value={teacherPicture(p)} onPick={(src) => setTeacher('picture', src)} />
          </Field>
          <Field name="Teacher’s voice" note="A new voice is recorded for every slide the next time you save (it takes a few minutes).">
            <div className="flex items-center gap-2">
              <select className={input} value={p.teacher.voice ?? TTS_VOICE} aria-label="Teacher’s voice" onChange={(e) => setTeacher('voice', e.target.value)}>
                {TEACHER_VOICES.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
              </select>
              <HearVoice voice={p.teacher.voice ?? TTS_VOICE} name={p.teacher.name} />
            </div>
          </Field>
          {feature('explainToFinn', 'Explain it to Finn', 'At the end of a topic (twice a lesson at most), Finn asks the learner to explain one of its ideas to him. He says what clicked, or asks once about the missing part, and the teacher fills in the rest. Not in the static version.')}
          {feature('guidingQuestions', 'A guiding question before the answer', 'Now and then, when a learner asks something they can work out, the teacher first asks one small question to get them thinking, then answers, building on what they said. “Just tell me” always gets the answer.')}
          {feature('workedExamples', 'Worked examples when stuck', 'When a learner is really stuck on a hands-on activity (wrong on several items, or the same one three times; never just one slip), the teacher walks through the one they got wrong most, step by step, on a board, once they’ve finished it.')}
          {feature('lessonMap', '“Where am I?” map', 'Learners can open a map of the lesson: ideas done are ticked, the one being taught is lit up, and a tap goes back to one. The ideas are the ones in your idea map (none: the slides’ titles).')}
          {feature('laserTracing', 'Laser follows lines', 'On the lesson’s own drawings (a timeline, a graph, steps, a clock…), the laser runs along the line to the part being named, or round it. On a picture, it follows a line you draw (Laser, “Draw a line”).')}
          {feature('guessFirst', 'Guess first', 'Before some topics (three a lesson at most), the teacher asks for a guess at something the topic is about to teach, then comes back to it when the answer has been said. No score. The questions are under “Intro & questions”, on each topic’s first slide.')}
          {feature('hintLadder', 'Hints in steps', 'In the hands-on activities, a learner who is stuck gets a small hint, then a bigger one, and only then does the teacher explain it. Wrong tries bring the hints, and there is a Hint button.')}
          {feature('betterTalk', 'Better conversation', 'The teacher invites (“you could try…”) instead of ordering, gives a clue or asks a question when a learner is stuck, uses some of the learner’s own words, says a short line while thinking, and says so when it didn’t catch what someone said. The classmates never act like a close friend.')}
          {feature('saysAi', 'Says it’s a computer', 'At the start, the teacher says they and the classmates are computers and can be wrong sometimes. Asked, they say so too.')}
          {feature('ownLanguage', 'Questions in the learner’s own language', 'A learner who asks in another language (say Spanish, in an English lesson) gets the answer in that language. The lesson itself stays in its language.')}
          <div>
            {withSuggest('practical', 'Leo’s practical questions are about')}
            <input className={input} value={p.practical} maxLength={200} aria-label="Leo’s practical questions are about" onChange={(e) => set('practical', e.target.value)} />
            {suggestNote('practical')}
          </div>
          <div>
            {withSuggest('jokesAt', 'The teacher’s jokes are aimed at')}
            <input className={input} value={p.jokesAt} maxLength={80} aria-label="The teacher’s jokes are aimed at" onChange={(e) => set('jokesAt', e.target.value)} />
            {suggestNote('jokesAt')}
            <p className={hint}>Never at the learner. The teacher’s tone stays the same for every lesson.</p>
          </div>
        </>
      )}

      {part === 'ending' && (
        <>
          <LessonEnding deck={deck} onRecap={onRecap} onQuiz={onQuiz} />
          {feature('quizRecall', 'Quiz: the question first', 'In the quiz at the end, learners see the question on its own and think of an answer, then press “Show the choices”.')}
          <div>
            {withSuggest('familyThings', '3 things to tell your family')}
            <TextList items={p.familyThings} onChange={(v) => set('familyThings', v)} add="Add one" max={5} placeholder="One thing worth telling at home…" />
            {suggestNote('familyThings')}
          </div>
          {SHOW_LEARN_MORE && (
            <Field name="Learn more (a link)">
              <input className={input} value={p.learnMore?.label ?? ''} maxLength={120} placeholder="Its name" onChange={(e) => set('learnMore', { label: e.target.value, url: p.learnMore?.url ?? '' })} />
              <input className={`${input} mt-1.5`} value={p.learnMore?.url ?? ''} maxLength={500} placeholder="https://…" onChange={(e) => set('learnMore', e.target.value || p.learnMore?.label ? { label: p.learnMore?.label ?? '', url: e.target.value } : null)} />
            </Field>
          )}
        </>
      )}

      {part === 'sources' && (
        <>
          <p className="text-xs text-slate-600">Shown on the lesson’s sources page and in the PDF.</p>
          {p.sources.map((s, i) => (
            <div key={i} className="rounded-lg border border-slate-200 bg-slate-50 p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-semibold text-slate-800">Source {i + 1}</span>
                <button className="w-7 h-7 rounded text-slate-500 hover:text-red-700 hover:bg-red-50" title="Take this out" aria-label={`Take source ${i + 1} out`} onClick={() => set('sources', p.sources.filter((_, j) => j !== i))}>✕</button>
              </div>
              <GrowText fill={false} minRows={1} value={s.title} placeholder="Title" aria-label="Title" onChange={(e) => set('sources', p.sources.map((x, j) => (j === i ? { ...x, title: e.target.value.replace(/\n/g, ' ') } : x)))} />
              <input className={input} value={s.org} placeholder="Who published it" aria-label="Who published it" onChange={(e) => set('sources', p.sources.map((x, j) => (j === i ? { ...x, org: e.target.value } : x)))} />
              <input className={input} value={s.url} placeholder="https://…" aria-label="Its link" onChange={(e) => set('sources', p.sources.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))} />
            </div>
          ))}
          <button className={`${small} self-start`} onClick={() => set('sources', [...p.sources, { title: '', org: '', url: '' }])}>＋ Add a source</button>
        </>
      )}
    </div>
  );
}

/** A setting: its name, its field, and a line on what it does */
function Field({ name, note, children }: { name: string; note?: string; children: React.ReactNode }) {
  return <div><span className={label}>{name}</span>{children}{note && <p className={hint}>{note}</p>}</div>;
}

/** The knowledge bases, typed with commas between. What's typed stays as typed (a comma at the end too) until the field is
 *  left. Was: tidied at each key, so the comma went as soon as it was typed and a second name couldn't be added. */
function KnowledgeBases({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [text, setText] = useState<string | null>(null);
  return (
    <input className={input} value={text ?? value.join(', ')} placeholder="blue-catfish" aria-label="Knowledge bases it searches"
      onChange={(e) => { setText(e.target.value); onChange(e.target.value.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean)); }}
      onBlur={() => setText(null)} />
  );
}
