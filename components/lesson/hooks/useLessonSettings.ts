'use client';

import { useState, useRef, useEffect } from 'react';
import { loadVoiceSpeed, setVoiceSpeed, DEFAULT_VOLUME, loadVolume, setVolume, type VoiceSpeed } from '@/lib/voiceSpeed';
import { useMedia } from '@/components/lesson/useMedia';
import type { Lesson } from '@/components/lesson/hooks/useLessonSetup';

/**
 * The learner's own settings (the Options menu: voice speed, volume, sounds, larger text, contrast, chat, classmates,
 * camera, interrupting), the guide, and what kind of screen they are on.
 */
export function useLessonSettings({ lesson }: { lesson: Lesson }) {
  const { study, cameraStart, staticMode, matesAllowed, preview, deck } = lesson;
  const [interruptOn, setInterruptOn] = useState(false);   // talk over the professor (opt-in: opens the mic)
  const [cameraOn, setCameraOn] = useState(study ? !!study.camera && study.group !== 'static' : cameraStart && !staticMode);   // emotion check-in, presence, hand raise (opt-in; on in the study when they allowed it in the check)
  // The class chat: beside the slide on a computer (✕ hides it), a pull-out on a phone (the latest line shows under the slide)
  const [chatOpen, setChatOpen] = useState(true);
  const showTranscript = chatOpen;   // (the old top-right transcript's switch: SHOW_FLOATING_TRANSCRIPT)
  const [pulled, setPulled] = useState<null | 'chat' | 'mates'>(null);   // a phone (or a small screen): the panel pulled out
  const desk = useMedia('(min-width: 1024px)');    // room for the chat beside the slide
  const wide = useMedia('(min-width: 1600px)') && matesAllowed;    // room for the chat on the left and the classmates on the right
  const [optionsOpen, setOptionsOpen] = useState(false);          // the ⚙ Options menu
  const [optionsRoom, setOptionsRoom] = useState<number | null>(null);   // how tall it may be: the room above its button
  const optionsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!optionsOpen) return;
    const close = (e: PointerEvent) => { if (!optionsRef.current?.contains(e.target as Node)) setOptionsOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOptionsOpen(false); };
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', esc);
    return () => { window.removeEventListener('pointerdown', close); window.removeEventListener('keydown', esc); };
  }, [optionsOpen]);
  // "Here's what you can do" (components/canvas/LessonGuide): a page before the start screen (not in the editor's
  // previews), and over the lesson from ❓ (the lesson paused meanwhile)
  const [guideSeen, setGuideSeen] = useState(!!preview);
  const [guideOpen, setGuideOpen] = useState<{ wasPlaying: boolean } | null>(null);
  const [classmateOn, setClassmateOn] = useState(matesAllowed);         // the AI classmates (Maya, Finn, Leo) ask at topic ends; Finn plays in hands-on boxes
  // Hands-on sounds (pop, bonk, chime): on unless turned off (remembered on this browser)
  const [soundsOn, setSoundsOn] = useState(true);
  const soundsOnRef = useRef(soundsOn);
  soundsOnRef.current = soundsOn;
  // A phone held upright (the "turn it sideways" tip), and a short screen (a phone turned sideways)
  const phonePortrait = useMedia('(orientation: portrait) and (max-width: 640px)');
  const shortScreen = useMedia('(max-height: 500px)');
  // A phone turned sideways: the class chat docked on the right, the slide and the named buttons (two rows) on the left
  // (was: icon-only buttons, the chat's last line under a small slide, and the chat a pull-out)
  const sideways = useMedia('(orientation: landscape) and (max-height: 500px) and (min-width: 600px)');
  const [rotateClosed, setRotateClosed] = useState<ReadonlySet<string>>(new Set());   // closed for: 'lesson', and hands-on boxes' ids
  // How fast the voices talk (remembered on this browser)
  const [voiceSpeed, setSpeed] = useState<VoiceSpeed>(1);
  useEffect(() => { setSpeed(loadVoiceSpeed()); }, []);
  const chooseSpeed = (v: VoiceSpeed) => { setVoiceSpeed(v); setSpeed(v); };
  // Volume: every voice in the lesson, 70% to begin with (lib/voiceSpeed.ts)
  const [volume, setVolumeState] = useState(DEFAULT_VOLUME);
  useEffect(() => { setVolumeState(loadVolume()); }, []);
  const chooseVolume = (v: number) => { setVolume(v); setVolumeState(v); };
  const lastVolume = useRef(DEFAULT_VOLUME);   // (what Unmute goes back to)
  useEffect(() => { try { setSoundsOn(localStorage.getItem('handsOnSounds') !== 'off'); } catch { /* private mode */ } }, []);
  const toggleSounds = () => setSoundsOn((on) => {
    try { localStorage.setItem('handsOnSounds', on ? 'off' : 'on'); } catch { /* private mode */ }
    return !on;
  });
  // Easier to see: larger words around the slide, and stronger contrast (remembered on this browser). Offered in the
  // lessons made with the lesson builder; the blue catfish lesson's menu stays as it was.
  const easierToSee = !/^blue-catfish/.test(deck.lessonId) && deck.lessonId !== 'sample';
  const [bigText, setBigText] = useState(false);
  const [highContrast, setHighContrast] = useState(false);
  useEffect(() => {
    if (!easierToSee) return;
    try { setBigText(localStorage.getItem('lessonBigText') === 'on'); setHighContrast(localStorage.getItem('lessonHighContrast') === 'on'); } catch { /* private mode */ }
  }, [easierToSee]);
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('lesson-big', bigText);   // (the words only, a fifth bigger: globals.css)
    root.classList.toggle('lesson-hc', highContrast);
    root.classList.toggle('lesson-keys', easierToSee);   // (the keyboard's place, ringed: globals.css)
    return () => { root.classList.remove('lesson-big', 'lesson-hc', 'lesson-keys'); };
  }, [bigText, highContrast, easierToSee]);
  const toggleSee = (which: 'lessonBigText' | 'lessonHighContrast') => (which === 'lessonBigText' ? setBigText : setHighContrast)((on) => {
    try { localStorage.setItem(which, on ? 'off' : 'on'); } catch { /* private mode */ }
    return !on;
  });
  const classmateOnRef = useRef(classmateOn);
  classmateOnRef.current = classmateOn;

  return {
    interruptOn, setInterruptOn, cameraOn, setCameraOn, chatOpen, setChatOpen, showTranscript, pulled, setPulled, desk, wide, optionsOpen,
    setOptionsOpen, optionsRoom, setOptionsRoom, optionsRef, guideSeen, setGuideSeen, guideOpen, setGuideOpen, classmateOn, setClassmateOn, soundsOn,
    soundsOnRef, phonePortrait, shortScreen, sideways, rotateClosed, setRotateClosed, voiceSpeed, chooseSpeed, volume, chooseVolume, lastVolume,
    toggleSounds, easierToSee, bigText, highContrast, toggleSee, classmateOnRef,
  };
}
export type Screen = ReturnType<typeof useLessonSettings>;
