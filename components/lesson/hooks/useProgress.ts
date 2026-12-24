'use client';

import { useState, useEffect, useCallback } from 'react';
import { readProgress, progressKey, type Progress } from '@/lib/lesson/progress';
import type { Lesson } from '@/components/lesson/hooks/useLessonSetup';
import type { Memory } from '@/components/lesson/hooks/useLessonMemory';
import type { Playback } from '@/components/lesson/hooks/usePlayback';
import type { Confusion } from '@/components/lesson/hooks/useConfusion';

/**
 * "Continue where you left off": the place, and what the classmates and the meter remember, kept in this browser.
 */
export function useProgress({ lesson, now, play, conf }: { lesson: Lesson; now: Memory; play: Playback; conf: Confusion }) {
  const { preview, startAt, deck, started } = lesson;
  const { finnResults, classmateTopics, classmateWho, lastMixUp, midTopics, shaky, carried, helperUsed, meter } = now;
  const { player, playerRef, introDone } = play;
  const { struggles } = conf;
  // Where they left off last time (not for previews, or a link to a given slide)
  const [resume, setResume] = useState<(Progress & { index: number }) | null>(null);
  useEffect(() => { if (!preview && !startAt) setResume(readProgress(deck)); }, [deck, preview, startAt]);
  const forgetProgress = useCallback(() => {
    try { localStorage.removeItem(progressKey(deck.lessonId)); } catch { /* private mode */ }
    setResume(null);
  }, [deck.lessonId]);
  // Keep where they are, for "Continue where you left off" (cleared when the lesson ends)
  const lessonOver = player.status === 'finished';
  const saveProgress = useCallback(() => {
    const progress: Progress = { slideId: deck.slides[playerRef.current.slideIndex]?.id ?? '', at: Date.now(), finn: [...finnResults.current], asked: [...classmateTopics.current],
      mates: { who: classmateWho.current, mixUp: lastMixUp.current, struggles: [...struggles.current], mid: [...midTopics.current], shaky: [...shaky.current], carried: [...carried.current], used: [...helperUsed.current] },
      meter: meter.current.save() };
    try { localStorage.setItem(progressKey(deck.lessonId), JSON.stringify(progress)); } catch { /* private mode: nothing kept */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deck]);
  const canSave = started && introDone && !preview && !lessonOver;
  useEffect(() => {
    if (!started || !introDone || preview) return;
    if (lessonOver) { forgetProgress(); return; }
    saveProgress();
  }, [started, introDone, preview, lessonOver, player.slideIndex, forgetProgress, saveProgress]);
  // ...and as the tab is hidden or closed (was: only on a new slide, so what happened on this one was lost: the meter's points)
  useEffect(() => {
    if (!canSave) return;
    const onHide = () => { if (document.visibilityState === 'hidden') saveProgress(); };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, [canSave, saveProgress]);

  return { resume, forgetProgress };
}
export type ProgressPart = ReturnType<typeof useProgress>;
