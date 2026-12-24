'use client';

import { useEffect, useRef, useState } from 'react';
import Icon from '@/components/Icon';
import { currentAudio } from '@/lib/canvas/aiFields';
import type { SlideElement } from '@/lib/canvas/types';
import { small } from './ui';

/** Plays a box's own recording, the one learners hear. (None, or the words changed since: it's recorded on the next save.) */
export default function HearIt({ el, mode = 'normal' }: { el: SlideElement; mode?: 'normal' | 'plain' }) {
  const [playing, setPlaying] = useState(false);
  const audio = useRef<HTMLAudioElement | null>(null);
  const url = currentAudio(el, mode);
  useEffect(() => () => { audio.current?.pause(); audio.current = null; setPlaying(false); }, [url]);
  const press = () => {
    if (playing) { audio.current?.pause(); setPlaying(false); return; }
    if (!url) return;
    const a = new Audio(url);
    audio.current = a;
    a.onended = a.onerror = () => setPlaying(false);
    setPlaying(true);
    a.play().catch(() => setPlaying(false));
  };
  return (
    <div className="flex items-center gap-2">
      <button className={`${small} flex items-center gap-1.5 disabled:opacity-50`} disabled={!url} onClick={press} data-hear={mode}><Icon name={playing ? 'pause' : 'play'} size={14} /> {playing ? 'Stop' : 'Hear it'}</button>
      {!url && <span className="text-xs text-slate-500">Recorded when you save.</span>}
    </div>
  );
}
