'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import { lessonMap } from '@/lib/canvas/lessonMap';
import type { Lesson } from '@/components/lesson/hooks/useLessonSetup';
import type { Memory } from '@/components/lesson/hooks/useLessonMemory';
import type { Playback } from '@/components/lesson/hooks/usePlayback';
import type { Confusion } from '@/components/lesson/hooks/useConfusion';
import type { Answers } from '@/components/lesson/hooks/useAnswers';
import type { Moves } from '@/components/lesson/hooks/useMoves';

/**
 * "Where am I?" (LESSON_MAP): the lesson's map, opened by its button or by asking for it. The lesson waits while it's
 * open. A tap on an idea already taught goes back to its slide, and the lesson carries on from there.
 */
export function useLessonMap({ lesson, now, play, conf, answers, moves }: { lesson: Lesson; now: Memory; play: Playback; conf: Confusion; answers: Answers; moves: Moves }) {
  const { deck, mapOffered, started } = lesson;
  const { mapWanted } = now;
  const { player, playerRef, variant, setVariant, tracking } = play;
  const { feel } = conf;
  const { variantAfter, variantMode, helperSeq, setHelperActive } = answers;
  const { settleTurn } = moves;
  const [mapOpen, setMapOpen] = useState(false);
  const paused = useRef(false);   // the lesson was playing, and waits for the map
  const map = useMemo(() => (mapOffered ? lessonMap(deck) : []), [deck, mapOffered]);
  const hasMap = mapOffered && started && map.some((t) => t.stops.length);

  /** asked: they said or typed it (that paused the lesson, so closing the map carries on) */
  const openMap = useCallback((asked = false) => {
    if (!hasMap) return false;
    const p = playerRef.current;
    paused.current = asked || p.status === 'playing' || p.status === 'finishing' || p.status === 'loading';
    if (p.status !== 'paused') p.pause();
    tracking.track('deck_command', { kind: 'map' });
    setMapOpen(true);
    return true;
  }, [hasMap, playerRef, tracking]);
  mapWanted.current = openMap;

  const closeMap = () => {
    setMapOpen(false);
    if (paused.current) playerRef.current.resume();
    paused.current = false;
  };

  /** To an idea's slide (one the lesson has got to) */
  const goToStop = (slide: number) => {
    const p = playerRef.current;
    if (slide > p.furthest()) return;
    setMapOpen(false);
    paused.current = false;
    settleTurn();
    if (variant) { variantAfter.current = null; variantMode.current = 'answer'; setVariant(null); helperSeq.current++; setHelperActive(null); }
    if (slide < p.slideIndex) feel('went_back', { slide: p.slideIndex, box: null });
    tracking.track('deck_command', { kind: 'mapGoTo' }, { jumps: 1 });
    p.goToSlide(slide);
  };

  return { map, hasMap, mapOpen, openMap, closeMap, goToStop, mapAt: player.slideIndex };
}
export type LessonMapPart = ReturnType<typeof useLessonMap>;
