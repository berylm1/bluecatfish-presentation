'use client';

import { Avatar, speakerOf, type Speaker } from '@/components/canvas/ClassChat';
import { CLASSMATES } from '@/lib/classmates';
import { t } from '@/lib/uiText';
import type { LessonParts } from '@/components/lesson/useLesson';

/**
 * The class discussion: a classmate's question, the learner's turn, and another classmate's reaction.
 */
export default function DiscussionRoom({ lesson, now, play, floor, topicEnd }: Pick<LessonParts, 'lesson' | 'now' | 'play' | 'floor' | 'topicEnd'>) {
  const { learnerName } = lesson;
  const { classmateSaying } = now;
  const { variant, selfCheck } = play;
  const { finnVerdict } = floor;
  const { room } = topicEnd;
  return (
    <>
      {room && !variant && !selfCheck && (() => {
        const speaker: Speaker | null = room.stage === 'you' ? 'you' : classmateSaying;
        return (
          <div className="absolute inset-0 z-10 rounded-2xl bg-slate-950/85 backdrop-blur-sm flex flex-col items-center justify-center gap-4 p-5 pb-20 text-white text-center" role="dialog" aria-label={t('Class discussion')}>
            <p className="text-xs uppercase tracking-[0.25em] text-cyan-300/80">{t('Class discussion')}</p>
            <div className="flex items-end justify-center gap-4 sm:gap-6">
              {(['maya', 'finn', 'leo', 'you'] as Speaker[]).map((w) => (
                <div key={w} className={`flex flex-col items-center gap-1 transition-opacity ${speaker && speaker !== w ? 'opacity-60' : ''}`}>
                  <Avatar who={w} learnerName={learnerName.trim()} size={speaker === w ? 76 : 54} speaking={speaker === w} />
                  <span className="text-xs">{w === 'you' && !learnerName.trim() ? t('You') : speakerOf(w, learnerName.trim()).name}</span>
                </div>
              ))}
            </div>
            <div className="max-w-xl rounded-2xl bg-white/10 border border-white/15 px-5 py-3">
              <p className="text-xs text-cyan-200 mb-1">{t('{name} asks', { name: CLASSMATES[room.asker].name })}</p>
              <p className="text-base sm:text-lg font-semibold leading-snug">{room.question}</p>
            </div>
            {room.mine && <p className="max-w-xl text-sm text-slate-200">{t('You')}: “{room.mine}”</p>}
            {room.stage === 'you' && (
              <div className="flex flex-wrap items-center justify-center gap-3 text-sm">
                <span>{t('Your turn: say it, or type it below. There’s no wrong answer.')}</span>
                <button className="px-3 py-1 rounded-full bg-white/15 hover:bg-white/25" onClick={() => finnVerdict('I’m not sure', 'button')}>{t('I’m not sure')}</button>
              </div>
            )}
          </div>
        );
      })()}
    </>
  );
}
