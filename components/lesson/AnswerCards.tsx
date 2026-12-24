'use client';

import { Avatar } from '@/components/canvas/ClassChat';
import { CLASSMATE_NAME } from '@/lib/voice';
import Icon from '@/components/Icon';
import { t } from '@/lib/uiText';
import type { LessonParts } from '@/components/lesson/useLesson';
import DiscussionRoom from '@/components/lesson/DiscussionRoom';

/**
 * Where the learner answers in their own words (typed, said, or a quick button): is Finn right, a guiding question,
 * explain it to Finn, the class discussion, and "tell me more about what you think".
 */
export default function AnswerCards(parts: LessonParts) {
  const { finnWaiting, finnReply, setFinnReply } = parts.now;
  const { finnVerdict } = parts.floor;
  const { explainAsk } = parts.explain;
  const { micStatus, talk } = parts.mic;
  return (
    <>
      {/* "Is Finn right?": a quick answer, or their own words (typed, or the mic). Was: only the three buttons */}
      {finnWaiting === 'buttons' && (
        // (a shine runs round its edge so it's hard to miss; it stops once they start answering in their own words)
        <div className={`absolute bottom-4 left-1/2 -translate-x-1/2 z-20 w-[min(36rem,92%)] flex flex-col gap-2 px-3 py-2.5 rounded-2xl bg-slate-900/90 text-white text-sm shadow-lg ${finnReply.trim() || micStatus === 'listening' ? '' : 'shine-edge'}`} role="dialog" aria-label={`Is ${CLASSMATE_NAME} right?`}>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <span>{t('Is {name} right?', { name: CLASSMATE_NAME })}</span>
            <button className="px-3 py-1 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-900 font-semibold" onClick={() => finnVerdict(`Not quite, ${CLASSMATE_NAME} is wrong.`, 'button')}>{t('Not quite!')}</button>
            <button className="px-3 py-1 rounded-full bg-white/15 hover:bg-white/25" onClick={() => finnVerdict(`Yes, ${CLASSMATE_NAME} is right.`, 'button')}>{t('He’s right')}</button>
            <button className="px-3 py-1 rounded-full bg-white/15 hover:bg-white/25" onClick={() => finnVerdict("I'm not sure.", 'button')} data-run-on>{t('Not sure')}</button>
          </div>
          <form className="flex items-center gap-2 pl-3 pr-1 py-1 rounded-full bg-white/10"
            onSubmit={(e) => { e.preventDefault(); if (finnReply.trim()) finnVerdict(finnReply.trim().slice(0, 400), 'typed'); }}>
            <input value={finnReply} onChange={(e) => setFinnReply(e.target.value)} maxLength={400}
              placeholder={t('Or say what you think, and why…')} aria-label="Your answer"
              className="flex-1 min-w-0 bg-transparent outline-none placeholder:text-white/45" />
            <button type="button" className={`w-8 h-8 shrink-0 rounded-full ${micStatus === 'listening' ? 'bg-red-500 animate-pulse' : 'bg-white/15 hover:bg-white/25'}`}
              onClick={() => talk()} disabled={micStatus === 'processing'} aria-label={micStatus === 'listening' ? 'Listening' : 'Say it'} title={t('Say it instead')}>
              {micStatus === 'listening' ? '●' : <Icon name="microphone" />}
            </button>
            <button className="px-3 py-1.5 shrink-0 rounded-full bg-cyan-500 hover:bg-cyan-400 text-slate-900 font-semibold disabled:opacity-40" disabled={!finnReply.trim()}>{t('Send')}</button>
          </form>
        </div>
      )}
      {/* A guiding question: what they think (typed, or the mic), or "Just tell me" */}
      {finnWaiting === 'guide' && (
        // (a short screen, a phone held sideways: one row, the box's words left out: the question is in the chat)
        <div className={`absolute bottom-4 left-1/2 -translate-x-1/2 z-20 w-[min(36rem,92%)] flex flex-col gap-2 px-3 py-2.5 rounded-2xl bg-slate-900/90 text-white text-sm shadow-lg [@media(max-height:500px)]:bottom-1 [@media(max-height:500px)]:flex-row-reverse [@media(max-height:500px)]:items-center [@media(max-height:500px)]:py-1.5 ${finnReply.trim() || micStatus === 'listening' ? '' : 'shine-edge'}`}
          role="dialog" aria-label={t('Your turn: what do you think?')} data-guide>
          <div className="flex items-center gap-2">
            <span className="flex-1 font-semibold text-cyan-300 [@media(max-height:500px)]:hidden">{t('Your turn: what do you think?')}</span>
            <button className="shrink-0 px-3 py-1 rounded-full bg-white/15 hover:bg-white/25" onClick={() => finnVerdict(t('Just tell me'), 'button')} data-run-on>{t('Just tell me')}</button>
          </div>
          <form className="flex items-center gap-2 pl-3 pr-1 py-1 rounded-full bg-white/10 [@media(max-height:500px)]:flex-1 [@media(max-height:500px)]:min-w-0"
            onSubmit={(e) => { e.preventDefault(); if (finnReply.trim()) finnVerdict(finnReply.trim().slice(0, 400), 'typed'); }}>
            <input value={finnReply} onChange={(e) => setFinnReply(e.target.value)} maxLength={400} autoFocus
              placeholder={t('Type what you think…')} aria-label={t('Type what you think…')}
              className="flex-1 min-w-0 bg-transparent outline-none placeholder:text-white/45" />
            <button type="button" className={`w-8 h-8 shrink-0 rounded-full ${micStatus === 'listening' ? 'bg-red-500 animate-pulse' : 'bg-white/15 hover:bg-white/25'}`}
              onClick={() => talk()} disabled={micStatus === 'processing'} aria-label={micStatus === 'listening' ? t('Listening') : t('Say it instead')} title={t('Say it instead')}>
              {micStatus === 'listening' ? '●' : <Icon name="microphone" />}
            </button>
            <button className="px-3 py-1.5 shrink-0 rounded-full bg-cyan-500 hover:bg-cyan-400 text-slate-900 font-semibold disabled:opacity-40" disabled={!finnReply.trim()}>{t('Send')}</button>
          </form>
        </div>
      )}
      {/* Explain it to Finn: their own words (typed, or the mic), or "I'm not sure" */}
      {finnWaiting === 'explain' && (
        <div className={`absolute bottom-4 left-1/2 -translate-x-1/2 z-20 w-[min(38rem,92%)] flex flex-col gap-2 px-3 py-2.5 rounded-2xl bg-slate-900/90 text-white text-sm shadow-lg [@media(max-height:500px)]:bottom-1 [@media(max-height:500px)]:flex-row-reverse [@media(max-height:500px)]:items-center [@media(max-height:500px)]:py-1.5 ${finnReply.trim() || micStatus === 'listening' ? '' : 'shine-edge'}`}
          role="dialog" aria-label={t('Explain it to {name}', { name: CLASSMATE_NAME })} data-explain>
          <div className="flex items-start gap-2">
            <span className="[@media(max-height:500px)]:hidden"><Avatar who="finn" size={28} /></span>
            <div className="flex-1 min-w-0 [@media(max-height:500px)]:hidden">
              <div className="text-xs font-semibold uppercase tracking-wide text-cyan-300">{t('Explain it to {name}', { name: CLASSMATE_NAME })}</div>
              {explainAsk && <div className="text-white/80 leading-snug">{explainAsk}</div>}
            </div>
            <button className="shrink-0 px-3 py-1 rounded-full bg-white/15 hover:bg-white/25" onClick={() => finnVerdict('I’m not sure', 'button')} data-run-on>{t('I’m not sure')}</button>
          </div>
          <form className="flex items-center gap-2 pl-3 pr-1 py-1 rounded-full bg-white/10 [@media(max-height:500px)]:flex-1 [@media(max-height:500px)]:min-w-0"
            onSubmit={(e) => { e.preventDefault(); if (finnReply.trim()) finnVerdict(finnReply.trim().slice(0, 600), 'typed'); }}>
            <input value={finnReply} onChange={(e) => setFinnReply(e.target.value)} maxLength={600} autoFocus
              placeholder={t('Explain it in your own words…')} aria-label={t('Explain it in your own words…')}
              className="flex-1 min-w-0 bg-transparent outline-none placeholder:text-white/45" />
            <button type="button" className={`w-8 h-8 shrink-0 rounded-full ${micStatus === 'listening' ? 'bg-red-500 animate-pulse' : 'bg-white/15 hover:bg-white/25'}`}
              onClick={() => talk()} disabled={micStatus === 'processing'} aria-label={micStatus === 'listening' ? t('Listening') : t('Say it instead')} title={t('Say it instead')}>
              {micStatus === 'listening' ? '●' : <Icon name="microphone" />}
            </button>
            <button className="px-3 py-1.5 shrink-0 rounded-full bg-cyan-500 hover:bg-cyan-400 text-slate-900 font-semibold disabled:opacity-40" disabled={!finnReply.trim()}>{t('Send')}</button>
          </form>
        </div>
      )}
      <DiscussionRoom {...parts} />
      {finnWaiting === 'open' && (
        <form className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 w-[min(36rem,92%)] flex items-center gap-2 pl-4 pr-1.5 py-1.5 rounded-full bg-slate-900/90 text-white text-sm shadow-lg max-sm:rounded-2xl"
          role="dialog" aria-label="Tell the professor what you think"
          onSubmit={(e) => { e.preventDefault(); if (finnReply.trim()) finnVerdict(finnReply.trim().slice(0, 400), 'typed'); }}>
          <input value={finnReply} onChange={(e) => setFinnReply(e.target.value)} maxLength={400} autoFocus
            placeholder={t('Type what you think…')} aria-label="Your answer"
            className="flex-1 min-w-0 bg-transparent outline-none placeholder:text-white/45" />
          <button type="button" className={`w-8 h-8 shrink-0 rounded-full ${micStatus === 'listening' ? 'bg-red-500 animate-pulse' : 'bg-white/15 hover:bg-white/25'}`}
            onClick={() => talk()} disabled={micStatus === 'processing'} aria-label={micStatus === 'listening' ? 'Listening' : 'Say it'} title={t('Say it instead')}>
            {micStatus === 'listening' ? '●' : <Icon name="microphone" />}
          </button>
          <button className="px-3 py-1.5 shrink-0 rounded-full bg-cyan-500 hover:bg-cyan-400 text-slate-900 font-semibold disabled:opacity-40" disabled={!finnReply.trim()}>{t('Send')}</button>
        </form>
      )}
    </>
  );
}
