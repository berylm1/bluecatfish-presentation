'use client';

import Icon from '@/components/Icon';
import { lessonLength } from '@/lib/canvas/lessonLength';
import { t } from '@/lib/uiText';
import { TEACHER } from '@/lib/lesson/teacher';
import type { LessonParts } from '@/components/lesson/useLesson';

/**
 * Before the lesson: what they will learn, their name, and Start (or Continue where you left off).
 */
export default function StartScreen({ lesson, progress, begin }: Pick<LessonParts, 'lesson' | 'progress' | 'begin'>) {
  const { deck, preview, isStatic, study, learnerName, setLearnerName, saysAi, matesAllowed } = lesson;
  const { resume, forgetProgress } = progress;
  const { startLesson } = begin;
  const length = lessonLength(deck.slides);
  const plan = {
    minutes: Math.max(1, Math.round(length.total / 60)),
    topics: length.topics.map((t) => deck.slides[t.start]?.topic?.trim()).filter((t): t is string => !!t),
  };
  return (
    <main className="min-h-screen flex flex-col items-center justify-center gap-6 bg-gradient-to-br from-sky-950 via-slate-900 to-cyan-950 text-white p-6">
      {preview && <div className="px-3 py-1 rounded-full bg-amber-400 text-slate-900 text-sm font-semibold">{deck.source === 'ai' ? 'Preview of the AI deck' : 'Preview of the saved draft'}</div>}
      <h1 className="text-4xl font-bold text-center">{deck.title}</h1>
      {/* What's ahead: the parts and about how long (learners who know where they're going take in more) */}
      {plan.topics.length > 0 && (
        <div className="w-full max-w-md rounded-2xl bg-white/5 border border-white/10 px-5 py-4" data-lesson-goals>
          <p className="text-sm font-semibold text-cyan-200">{plan.minutes === 1 && !deck.ui ? 'In about 1 minute you’ll learn:' : t('In about {minutes} minutes you’ll learn:', { minutes: plan.minutes })}</p>
          <ol className="mt-2 flex flex-col gap-1.5">
            {plan.topics.map((t, i) => (
              <li key={i} className="flex items-center gap-2.5">
                <span className="shrink-0 w-6 h-6 rounded-full bg-cyan-400/20 text-cyan-200 text-xs font-bold flex items-center justify-center">{i + 1}</span>
                <span>{t}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
      <p className="text-slate-300 text-center max-w-md"><Icon name="speaker" /> {t('Turn your sound on.')} {isStatic ? t('The professor takes you through the slides.') : t('Ask the professor anything, or say "repeat" or "simpler please" at any time.')}</p>
      {/* (SAYS_ITS_AI: said at the start of the lesson too) */}
      {saysAi && (
        <p className="-mt-3 text-sm text-slate-300 text-center max-w-md" data-says-ai>
          {matesAllowed ? t('Your teacher and classmates are computers (AI). They can be wrong sometimes.') : t('Your teacher is a computer (AI). It can be wrong sometimes.')}
        </p>
      )}
      {/* (the study: the name was asked on its own page before, app/study) */}
      {!study && <label className="flex flex-col items-center gap-1 text-sm text-slate-300">
        {t('What should {teacher} call you? (optional)', { teacher: TEACHER.name })}
        <input
          value={learnerName}
          onChange={(e) => setLearnerName(e.target.value.replace(/[^\p{L}\p{N} '.-]/gu, '').slice(0, 24))}
          onKeyDown={(e) => { if (e.key === 'Enter') startLesson(resume ?? undefined); }}
          autoFocus
          placeholder={t('Your first name')}
          maxLength={24}
          className="px-3 py-2 rounded-lg bg-white/10 text-white text-center placeholder:text-white/40 outline-none focus:bg-white/15 w-56"
        />
      </label>}
      {resume ? (
        <div className="flex flex-col items-center gap-3">
          <button
            onClick={() => startLesson(resume)} data-start
            className="px-8 py-4 rounded-2xl bg-cyan-400 hover:bg-cyan-300 text-slate-900 text-xl font-semibold"
          >
            {t('Continue where you left off')}
          </button>
          <span className="text-sm text-slate-300">{t('Slide {n} of {total}', { n: resume.index + 1, total: deck.slides.length })}{deck.slides[resume.index].topic ? ` · ${deck.slides[resume.index].topic}` : ''}</span>
          <button onClick={() => { forgetProgress(); startLesson(); }} className="text-sm text-slate-300 underline hover:text-white">{t('Start from the beginning')}</button>
        </div>
      ) : (
        <button
          onClick={() => startLesson()} data-start
          className="px-8 py-4 rounded-2xl bg-cyan-400 hover:bg-cyan-300 text-slate-900 text-xl font-semibold"
        >
          {t('Start Lesson')}
        </button>
      )}
    </main>
  );
}
