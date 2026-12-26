'use client';

import Icon from '@/components/Icon';
import { t } from '@/lib/uiText';
import type { LessonParts } from '@/components/lesson/useLesson';

/**
 * Above the slide: the chat and Start over, where they are in the lesson, and the classmates.
 */
export default function LessonHeader({ lesson, screen, play, begin, layout, places }: Pick<LessonParts, 'lesson' | 'screen' | 'play' | 'begin' | 'layout' | 'places'>) {
  const { study, preview, deck } = lesson;
  const { setPulled, matesHere } = screen;
  const { player } = play;
  const { startOver } = begin;
  const { sideDock, chatShown, edgeBtn, openChat, label, chatUnread, dot, matesShown, matesUnread } = layout;
  return (
    <div className={`w-full max-w-5xl flex items-start gap-2 ${sideDock ? '-mt-0.5' : ''}`}>
    {/* left: the chat (when it isn't showing) and start over; right: the classmates (when they aren't showing) */}
    <div className="flex-1 flex items-center gap-1 min-w-0">
      {!chatShown && (
        <button className={edgeBtn} onClick={openChat} aria-label={t('Chat')} title={t('Class chat')}><Icon name="chat-bubble" /><span className={label}> {t('Chat')}</span>{chatUnread && dot}</button>
      )}
      {/* Start over from the first slide: small and out of the way (the lesson may have picked up where they left off).
          (was: fixed at the top left, where the chat now goes on a wide screen) */}
      {player.status !== 'finished' && !study && (
        <button onClick={() => { if (window.confirm(t('Start the lesson over from the first slide?'))) startOver(); }} className={edgeBtn}
          title={t('Start the lesson over from the first slide?')} aria-label={t('Start over')}><Icon name="start-over" /><span className={label}> {t('Start over')}</span></button>
      )}
      {/* the map of the lesson's ideas (LESSON_MAP) */}
      {places.hasMap && (
        <button className={edgeBtn} onClick={() => places.openMap()} aria-haspopup="dialog" aria-label={t('Where am I?')} title={t('Where am I?')} data-map-open><Icon name="map" /><span className={label}> {t('Where am I?')}</span></button>
      )}
    </div>
    <div className={`uppercase tracking-widest text-cyan-200/70 text-center ${sideDock ? 'text-[10px] leading-tight' : 'text-xs'}`}>
      {preview && <span className="mr-2 text-amber-300">Preview ·</span>}
      {t('Topic {n} of {total}', { n: player.topicIndex + 1, total: player.topicCount })} · <span data-slide-at={player.slideIndex + 1} data-slide-count={deck.slides.length}>{t('Slide {n} of {total}', { n: player.slideIndex + 1, total: deck.slides.length })}</span>
      {player.mode === 'plain' && <span className="ml-2 text-amber-300">· plain version</span>}
      {player.status === 'finishing' && <span className="ml-2 text-emerald-300">· finishing the sentence, then listening</span>}
      {/* how far through the lesson */}
      <div className={`${sideDock ? 'mt-0.5 h-0.5' : 'mt-1.5 h-1'} rounded-full bg-white/10 overflow-hidden`} aria-hidden>
        <div className="h-full bg-cyan-300/70 rounded-full transition-[width] duration-700"
          style={{ width: `${player.status === 'finished' ? 100 : ((player.slideIndex + (player.clipCount ? Math.min(player.clipIndex, player.clipCount) / player.clipCount : 0)) / deck.slides.length) * 100}%` }} />
      </div>
    </div>
    <div className="flex-1 flex items-center justify-end min-w-0">
      {!matesShown && matesHere && (
        <button className={edgeBtn} onClick={() => setPulled('mates')} aria-label={t('Classmates')} title={t('Classmates')}><Icon name="classmates" /><span className={label}> {t('Classmates')}</span>{matesUnread && dot}</button>
      )}
    </div>
    </div>
  );
}
