'use client';

import Icon from '@/components/Icon';
import type { LessonParts } from '@/components/lesson/useLesson';

/**
 * A phone held upright: the slide (and a hands-on box) is small, so suggest turning it.
 * Shown again when a hands-on box starts, if it was closed.
 */
export default function RotateHint({ now, screen, play }: Pick<LessonParts, 'now' | 'screen' | 'play'>) {
  const { yourTurn } = now;
  const { phonePortrait, rotateClosed, setRotateClosed } = screen;
  const { player } = play;
  return (
    <>
      {phonePortrait && !rotateClosed.has(yourTurn ?? 'lesson') && player.status !== 'finished' && (
        <div className="flex items-center gap-2 pl-3 pr-1 py-1 rounded-full bg-white/10 border border-white/15 text-sm" role="note" data-rotate-hint>
          <span aria-hidden className="inline-block animate-[rotate-hint_2.4s_ease-in-out_infinite]"><Icon name="phone" /></span>
          <span>{yourTurn ? 'Turn your phone sideways: the hands-on box gets bigger' : 'Turn your phone sideways for a bigger slide'}</span>
          <button className="w-7 h-7 rounded-full hover:bg-white/15 text-white/70" onClick={() => setRotateClosed((c) => new Set(c).add(yourTurn ?? 'lesson'))} aria-label="Close"><Icon name="close" /></button>
        </div>
      )}
    </>
  );
}
