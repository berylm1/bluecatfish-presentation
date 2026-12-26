'use client';

import SlideCanvas from '@/components/canvas/SlideCanvas';
import { isIntroId } from '@/lib/canvas/intro';
import Quiz from '@/components/canvas/Quiz';
import { MORPH_HELPERS } from '@/lib/settings';
import { t } from '@/lib/uiText';
import { ClipAudio } from '@/components/canvas/MathVisuals';
import { SLIDE_WIDTH } from '@/components/lesson/slideWidth';
import { SPOTLIGHT } from '@/lib/lesson/timings';
import type { LessonParts } from '@/components/lesson/useLesson';
import EndScreen from '@/components/lesson/EndScreen';
import SlidePrompts from '@/components/lesson/SlidePrompts';
import AnswerCards from '@/components/lesson/AnswerCards';

/**
 * The middle of the page: the slide (or the quiz, or the end screen) and what comes up over it.
 */
export default function SlideStage(parts: LessonParts) {
  const { deck, quizRecall } = parts.lesson;
  const { activityHint, activitiesSolved, activitiesRevealed, activitiesDone, finnMoves, yourTurn } = parts.now;
  const { soundsOn, calm, easyRead } = parts.screen;
  const { playCue, tracking, player, variant, selfCheck, toast } = parts.play;
  const { helperActive } = parts.answers;
  const { quizShowing, quiz, endQuiz } = parts.end;
  const { laser, tracing, laserFollow, onActivityDone, settledTick, onActivityMistake, onFinn, activityGuides, ladder } = parts.hands;
  const { shownSlide } = parts.layout;
  return (
    <div className="relative" data-bubble-avoid data-bubble-slide>
      {quizShowing ? (
        quiz.state === 'asking' && (
          <Quiz questions={quiz.questions} width={SLIDE_WIDTH} recall={quizRecall} say={(text) => playCue({ text })}
            onAnswer={(i, right) => tracking.track('tutor_decision', { action: 'quiz_answer', right, q: quiz.questions[i]?.q.slice(0, 120) })}
            onDone={(right) => endQuiz('done', right)} onSkip={() => endQuiz('skipped')} />
        )
      ) : player.status === 'finished' ? (
        <EndScreen {...parts} />
      ) : (
        <ClipAudio.Provider value={variant ? null : player.getAudio}>
        <SlideCanvas slide={shownSlide} width={SLIDE_WIDTH} activeId={variant ? helperActive : player.activeId} morph={MORPH_HELPERS && !calm} easyRead={easyRead} laser={laser} tracing={tracing} follow={laserFollow} spotlight={SPOTLIGHT}
          interactive onActivityDone={onActivityDone} activityHint={activityHint}
          solvedActivities={activitiesSolved.current} revealedActivities={activitiesRevealed.current} settledActivities={activitiesDone.current} settledTick={settledTick} activitySounds={soundsOn} onActivityMistake={onActivityMistake}
          finnMoves={finnMoves} onFinn={onFinn} activityGuides={activityGuides} yourTurn={variant || selfCheck ? null : yourTurn} hints={ladder.boxes} />
        </ClipAudio.Provider>
      )}
      {/* A topic's introduction is being said: a small title card for the part that's starting */}
      {isIntroId(player.activeId) && !variant && !parts.guess.guessAsking && deck.slides[player.slideIndex]?.topic && (
        // the slide waits behind, softly dimmed, until the introduction is over
        <div key={player.slideIndex} className="absolute inset-0 z-10 flex items-center justify-center rounded-xl bg-slate-950/45 backdrop-blur-[2px] animate-[intro-fade_500ms_ease-out]" role="status">
          <div className="px-8 py-5 rounded-2xl bg-slate-900/90 text-white shadow-2xl text-center animate-[intro-card_600ms_ease-out]">
            <div className="text-xs uppercase tracking-widest text-cyan-300/90">{t('Part {n} of {total}', { n: player.topicIndex + 1, total: player.topicCount })}</div>
            <div className="text-2xl font-bold mt-1">{deck.slides[player.slideIndex].topic}</div>
          </div>
        </div>
      )}
      <SlidePrompts {...parts} />
      <AnswerCards {...parts} />
      {toast && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 px-4 py-2 rounded-full bg-slate-900/85 text-white text-sm shadow-lg" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}
