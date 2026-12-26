'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Transcript from '@/components/canvas/Transcript';
import CameraBubble from '@/components/canvas/CameraBubble';
import LessonMap from '@/components/lesson/LessonMap';
import LessonGuide from '@/components/canvas/LessonGuide';
import Icon from '@/components/Icon';
import ChatPanels from '@/components/lesson/ChatPanels';
import ChatPeek from '@/components/lesson/ChatPeek';
import LessonControls from '@/components/lesson/LessonControls';
import LessonHeader from '@/components/lesson/LessonHeader';
import RotateHint from '@/components/lesson/RotateHint';
import SlideStage from '@/components/lesson/SlideStage';
import StartScreen from '@/components/lesson/StartScreen';
import { useLesson, type LessonParts } from '@/components/lesson/useLesson';
import { loadDeck, type Loaded } from '@/lib/canvas/loadDeck';
import { DEFAULT_LESSON } from '@/lib/canvas/lessons';
import { CLASSMATES } from '@/lib/classmates';
import { TEACHER } from '@/lib/lesson/teacher';
import { SHOW_SOURCES_UNDER_LESSON, SHOW_FLOATING_TRANSCRIPT, ANSWER_BOX_UNDER_SLIDE } from '@/lib/settings';
import { LIVE_VERSION, preloadedDeck, studyLesson, studyPost, type StudyRecord } from '@/lib/study/client';
import { t } from '@/lib/uiText';

/*
 * The canvas presentation (see docs/customization-plan.md).
 *   /presentation                    → the default lesson
 *   /presentation?lesson=<id>        → another lesson
 *   /presentation?lesson=<id>&preview=1 → that lesson's saved draft (editors only)
 *   /presentation?lesson=<id>&preview=ai → that lesson's AI deck (editors only)
 *   /presentation?lesson=sample      → the built-in sample deck
 * A lesson plays its published deck; with none, its AI deck.
 * The learner can interrupt, ask questions, say they're lost (variant slides),
 * and with the camera on the professor notices confusion, looking away and a
 * raised hand.
 *
 * This file: loading the lesson, and what goes where on the page. How the lesson works is in components/lesson
 * (useLesson.ts puts it together); its lines, timings and other plain helpers are in lib/lesson.
 */

export default function CanvasPresentation() {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [startAt, setStartAt] = useState(0);   // &slide=N (1-based): start there (the editor's "▶ From this slide")
  const [study, setStudy] = useState<StudyRecord | null>(null);   // in the online study (app/study): ?study=<their id>
  const [studyReady, setStudyReady] = useState(true);   // (in the study: the lesson waits for the group from the server)
  const [staticMode, setStaticMode] = useState(false);
  const [cameraStart, setCameraStart] = useState(false);   // ?camera=1 (outside the study): "Yes" to the home page's camera question   // ?mode=static (outside the study): the static version, as its static group had it

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    // (the study: the lesson version recorded for them when they pressed Start; null: not known)
    let recorded: Promise<string | null> = Promise.resolve(null);
    if (params.get('study')) {
      const s = studyLesson();
      if (!s) { setError('This lesson link is part of the study: start it from the study page (/study) on this browser.'); return; }
      // the group the server gave them (not what this browser says: it could be edited); offline: the browser's
      setStudyReady(false);
      const got = studyPost<{ group?: StudyRecord['group']; lessonVersion?: string | null }>('get', { id: s.id, study: s.study ?? 1 });
      recorded = got.then((d) => d.lessonVersion ?? null, () => null);
      got
        .then((d) => setStudy(d.group ? { ...s, group: d.group } : s))
        .catch(() => setStudy(s))
        .finally(() => setStudyReady(true));
    }
    const lesson = params.get('lesson') || DEFAULT_LESSON.id;
    if (!params.get('study') && params.get('mode') === 'static') setStaticMode(true);
    if (!params.get('study') && params.get('mode') !== 'static' && params.get('camera') === '1') setCameraStart(true);   // (the home page's camera question)
    const pv = params.get('preview');
    const at = Number(params.get('slide'));
    if (Number.isInteger(at) && at > 1) setStartAt(at - 1);
    // (the study: the deck was loaded during the checks and quiz 1, app/study; used only if it's the version recorded
    // for them at Start: the study's version could have been changed in between)
    const ahead = params.get('study') && !pv ? preloadedDeck(lesson) : null;
    const load = () => loadDeck(lesson, pv === 'ai' ? 'ai' : pv ? 'draft' : null, pv ? null : params.get('study'));
    (ahead
      ? recorded.then((v) => (v && v === (ahead.version ?? LIVE_VERSION) ? { deck: ahead.deck, preview: false } : load()))
      : load())
      .then(setLoaded)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  if (error || !loaded || !studyReady) {
    return (
      <main className="min-h-screen flex flex-col items-center justify-center gap-4 bg-gradient-to-br from-sky-950 via-slate-900 to-cyan-950 text-white p-6 text-center">
        {error ? (
          <>
            <p className="text-lg text-red-200 max-w-md">{error}</p>
            {/study/.test(error) && <Link href="/study" className="px-6 py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-900 font-semibold">Go to the study</Link>}
          </>
        ) : (
          <>
            <div className="w-10 h-10 rounded-full border-4 border-cyan-300/30 border-t-cyan-300 animate-spin" />
            <p className="text-slate-300">Getting the lesson ready… (the first time, this can take a few minutes)</p>
          </>
        )}
      </main>
    );
  }
  return <Player deck={loaded.deck} preview={loaded.preview} startAt={Math.min(startAt, loaded.deck.slides.length - 1)} study={study} staticMode={staticMode} cameraStart={cameraStart} />;
}

function Player(props: Parameters<typeof useLesson>[0]) {
  const parts = useLesson(props);
  const { lesson, now, screen, play, cam, moves, layout } = parts;
  const { started, isStatic, matesAllowed, deck } = lesson;
  const { classmateOn, cameraOn, guideOpen, setGuideOpen } = screen;
  const { player, selfCheck, variant } = play;

  if (!started && !screen.guideSeen) return <LessonGuide isStatic={isStatic} mates={matesAllowed && classmateOn} onDone={() => { screen.setGuideSeen(true); window.scrollTo(0, 0); }} />;
  if (!started) return <StartScreen {...parts} />;
  return (
    <main className="min-h-screen flex flex-col items-center justify-center gap-4 bg-gradient-to-br from-sky-950 via-slate-900 to-cyan-950 text-white px-4 py-4 max-sm:px-2 [@media(max-height:500px)]:gap-2 [@media(max-height:500px)]:py-2" style={layout.mainStyle}>
      <FloatingTranscript {...parts} />
      <LessonHeader {...parts} />

      {cameraOn && <CameraBubble sees={cam.cameraSees} progress={cam.handProgress} />}
      {guideOpen && <LessonGuide overlay isStatic={isStatic} mates={matesAllowed && classmateOn} onDone={() => { const was = guideOpen.wasPlaying; setGuideOpen(null); if (was) moves.resumeLesson(); }} />}

      <RotateHint {...parts} />
      <LessonMap {...parts} />
      <SlideStage {...parts} />
      <ChatPeek {...parts} />

      {/* clip dots: one per spoken element on this slide (sideways with the chat docked: none, the slide gets the room) */}
      {!layout.sideDock && <div className={`flex gap-1.5 h-2 ${now.yourTurn && !variant && !selfCheck ? 'invisible' : ''}`} aria-hidden>
        {Array.from({ length: player.clipCount }, (_, i) => (
          <span key={i} className={`w-6 h-1.5 rounded-full ${i < player.clipIndex ? 'bg-cyan-300' : i === player.clipIndex ? 'bg-cyan-300 animate-pulse' : 'bg-white/20'}`} />
        ))}
      </div>}

      <AnswerBox {...parts} />
      <LessonControls {...parts} />
      {/* (was under the lesson: it led out of the lesson mid-way. Now on the lesson's end screen, and the study's last page) */}
      {SHOW_SOURCES_UNDER_LESSON && (
      <footer className="text-xs text-white/40 [@media(max-height:500px)]:hidden" data-bubble-avoid>
        <Link href={`/sources?lesson=${encodeURIComponent(deck.lessonId)}`} className="underline hover:text-white/70">{t('View sources')}</Link>
      </footer>
      )}

      <ChatPanels {...parts} />
    </main>
  );
}

/** The old transcript at the top right (switched off: SHOW_FLOATING_TRANSCRIPT; the class chat has what's said) */
function FloatingTranscript({ now, screen, play, chatLog }: Pick<LessonParts, 'now' | 'screen' | 'play' | 'chatLog'>) {
  const { yourTurn, classmateSaying } = now;
  const { showTranscript, shortScreen } = screen;
  const { player, cues, tutor, selfCheck } = play;
  const { earlierDialogue } = chatLog;
  // (a phone turned sideways: out of the way while it's the learner's turn, so the hands-on box has the screen, and on the end screen)
  return SHOW_FLOATING_TRANSCRIPT && showTranscript && !(shortScreen && (yourTurn || player.status === 'finished')) && (cues.saying
      ? <Transcript speaker={classmateSaying ? `${CLASSMATES[classmateSaying].name} · classmate` : TEACHER.name} text={cues.saying} dialogue={tutor.history} />
      : tutor.speaking || tutor.thinking
        ? <Transcript speaker={`${TEACHER.name} · answering`} text={tutor.exchange?.answer || (tutor.thinking ? 'thinking…' : '')} dialogue={earlierDialogue}
            question={tutor.exchange ? { text: tutor.exchange.question, asker: tutor.exchange.asker } : undefined} />
        : !selfCheck && <Transcript speaker={player.mode === 'plain' ? `${TEACHER.name} · plain version` : TEACHER.name} text={player.captionText} getAudio={player.getAudio} dialogue={tutor.history} />);
}

/** The question and the professor's answer under the slide, while it's being answered (switched off: ANSWER_BOX_UNDER_SLIDE; the chat has it) */
function AnswerBox({ play }: Pick<LessonParts, 'play'>) {
  const { tutor } = play;
  return tutor.exchange && ANSWER_BOX_UNDER_SLIDE && (
    <div className="w-full max-w-3xl rounded-xl bg-white/10 border border-white/15 px-4 py-3 text-sm relative" role="status" data-bubble-avoid>
      <button className="absolute top-2 right-3 text-white/50 hover:text-white" onClick={tutor.clearExchange} aria-label="Close"><Icon name="close" /></button>
      <p className={tutor.exchange.asker ? 'text-amber-200' : 'text-cyan-200/90'}><b>{tutor.exchange.asker ?? 'You'}:</b> {tutor.exchange.question}</p>
      <p className="mt-1 text-white/90">
        <b>{TEACHER.name}:</b>{' '}
        {tutor.thinking && !tutor.exchange.answer ? <span className="animate-pulse">thinking…</span> : tutor.exchange.answer}
      </p>
    </div>
  );
}
