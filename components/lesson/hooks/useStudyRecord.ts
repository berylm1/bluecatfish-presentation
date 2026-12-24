'use client';

import { useEffect } from 'react';
import { studyPost, writeStudy } from '@/lib/study/client';
import { signals } from '@/lib/signals';
import type { Lesson } from '@/components/lesson/hooks/useLessonSetup';
import type { Memory } from '@/components/lesson/hooks/useLessonMemory';
import type { Playback } from '@/components/lesson/hooks/usePlayback';

/**
 * The study only: when a participant started the lesson and when they finished it.
 */
export function useStudyRecord({ lesson, now, play }: { lesson: Lesson; now: Memory; play: Playback }) {
  const { study, started } = lesson;
  const { finnResults } = now;
  const { player } = play;
  // The study: when the lesson started (and this start's session, to join what they did), and when it ended
  useEffect(() => {
    if (!study || !started) return;
    studyPost('save', { id: study.id, lessonStarted: true, lessonSession: signals.session, study: study.study ?? 1 }).catch(() => { /* not worth stopping the lesson */ });
  }, [study, started]);
  const studyFinished = !!study && started && player.status === 'finished';
  useEffect(() => {
    if (!studyFinished || !study) return;
    // (and how they did on Finn's mix-ups, for the badge on the last screen: this browser only, not sent to the study)
    const finn = [...finnResults.current.values()].filter((r) => r.kind !== 'other');
    writeStudy({ ...study, step: 'post', ...(finn.length ? { finn: { caught: finn.filter((r) => r.kind === 'caught').length, of: finn.length } } : {}) });
    studyPost('save', { id: study.id, lessonFinished: true, step: 'post', study: study.study ?? 1 }).catch(() => { /* the study page carries on from the browser's step */ });
  }, [studyFinished, study, finnResults]);
}
