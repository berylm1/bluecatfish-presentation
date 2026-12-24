'use client';

import Link from 'next/link';
import Icon, { type IconName } from '@/components/Icon';
import { lessonLength } from '@/lib/canvas/lessonLength';
import { HARDEST_FROM_METER, SHOW_RECAP_ON_END } from '@/lib/settings';
import { FinnBadge, FamilyCard } from '@/components/TakeHome';
import { t } from '@/lib/uiText';
import { STUDIES } from '@/lib/study/content';
import { meterHardest, hardestTopic, finnScore } from '@/lib/lesson/ending';
import { tb } from '@/components/lesson/BoldLine';
import { SLIDE_WIDTH } from '@/components/lesson/slideWidth';
import type { LessonParts } from '@/components/lesson/useLesson';
import type React from 'react';

/**
 * The end: what the learner did, as achievements popping in one by one (was: the recap's text again, which
 * Professor Marine says anyway, and only "Start over").
 * (the lesson on its own: taller than a slide, with the badge and the family card: it scrolls)
 */
export default function EndScreen({ lesson, now, play, end, begin }: Pick<LessonParts, 'lesson' | 'now' | 'play' | 'end' | 'begin'>) {
  const { deck, topicOf, study, learnerName, profile } = lesson;
  const { meter, finnResults, activitiesSolved, activitiesRevealed, answersShown, learnerQuestions } = now;
  const { player, lessonStartedAt, cues } = play;
  const { stateOf, quiz } = end;
  const { startOver } = begin;
  // the end screen: the hardest topic, to go over again
  const hardestName = player.status === 'finished' ? (HARDEST_FROM_METER ? meterHardest(deck, topicOf, meter.current) : hardestTopic(deck, topicOf, stateOf, finnResults.current)) : null;
  const finnSummary = player.status === 'finished' ? finnScore(finnResults.current) : '';
  // Finn's mix-ups the learner caught, for the badge on the end screen (the lesson on its own)
  const endFinn = (() => { const r = [...finnResults.current.values()].filter((x) => x.kind !== 'other'); return { caught: r.filter((x) => x.kind === 'caught').length, of: r.length }; })();
  // "Go over it again": the slide the meter found hardest in that topic (was: the topic's first slide; still, without the meter)
  const hardestStart = hardestName ? deck.slides.findIndex((s) => s.topic?.trim() === hardestName) : -1;
  const hardestSlide = HARDEST_FROM_METER && hardestStart >= 0 ? meter.current.topic(topicOf[hardestStart] ?? 0).hardest?.slide : undefined;
  const finishedHardest = hardestName ? { name: hardestName, index: hardestSlide !== undefined && topicOf[hardestSlide] === topicOf[hardestStart] ? hardestSlide : hardestStart } : null;
  // What the learner did, for the end screen
  const achievements: { icon: IconName; text: React.ReactNode }[] = [];
  if (player.status === 'finished') {
    const topics = lessonLength(deck.slides).topics.map((t) => deck.slides[t.start]?.topic?.trim()).filter(Boolean);
    achievements.push({ icon: 'book', text: topics.length > 1 ? tb('You finished every part: {parts}', { parts: topics.join(', ') }) : topics[0] ? tb('You finished the lesson: {part}', { part: topics[0] }) : t('You finished the lesson') });
    const handsOn = [...activitiesSolved.current].filter((id) => !activitiesRevealed.current.has(id) && !answersShown.current.has(id)).length;
    if (handsOn) achievements.push({ icon: 'hands-on-activity', text: tb(handsOn === 1 ? 'You solved {n} hands-on activity yourself' : 'You solved {n} hands-on activities yourself', { n: handsOn }) });
    if (quiz.state === 'done') achievements.push({ icon: 'check-mark', text: tb(quiz.right === quiz.questions.length ? 'Quiz: {right} of {of} right. Perfect!' : 'Quiz: {right} of {of} right', { right: quiz.right, of: quiz.questions.length }) });
    if (finnSummary) achievements.push({ icon: 'classmates', text: finnSummary });
    const asked = learnerQuestions.current;
    if (asked) achievements.push({ icon: 'raised-hand', text: tb(asked === 1 ? 'You asked {n} question: curious minds learn more' : 'You asked {n} questions: curious minds learn more', { n: asked }) });
    const minutes = lessonStartedAt.current ? Math.max(1, Math.round((Date.now() - lessonStartedAt.current) / 60000)) : 0;
    if (minutes) achievements.push({ icon: 'clock', text: tb(minutes === 1 ? 'You stuck with it for {n} minute' : 'You stuck with it for {n} minutes', { n: minutes }) });
  }
  return (
    <div
      className={`flex flex-col items-center gap-4 bg-gradient-to-b from-cyan-50 to-white text-slate-900 rounded-2xl p-6 sm:p-10 text-center max-sm:!aspect-auto [@media(max-height:500px)]:!aspect-auto [@media(max-height:500px)]:p-4 ${study ? 'justify-center' : 'justify-start overflow-y-auto'}`}
      style={study ? { width: SLIDE_WIDTH, aspectRatio: '16 / 9' } : { width: SLIDE_WIDTH, minHeight: `calc(${SLIDE_WIDTH} * 9 / 16)`, maxHeight: 'calc(100vh - 150px)' }} data-end-screen
    >
      <div aria-hidden className="text-4xl sm:text-5xl animate-[pop-in_500ms_ease-out_both] text-cyan-600"><Icon name="celebration" /></div>
      <h2 className="text-2xl sm:text-3xl font-bold">{learnerName.trim() ? t("That's the lesson, {name}!", { name: learnerName.trim() }) : t("That's the lesson!")}</h2>
      {SHOW_RECAP_ON_END && deck.recap && <p className="text-lg max-w-2xl">{deck.recap}</p>}
      <ul className="w-full max-w-lg flex flex-col gap-2 text-left">
        {achievements.map((a, i) => (
          <li key={i} className="flex items-start gap-3 rounded-xl bg-white border border-cyan-100 shadow-sm px-4 py-2.5 animate-[pop-in_450ms_ease-out_both]"
            style={{ animationDelay: `${300 + i * 350}ms` }}>
            <span className="text-2xl leading-none mt-0.5 text-cyan-700"><Icon name={a.icon} /></span>
            <span className="text-sm sm:text-base">{a.text}</span>
          </li>
        ))}
      </ul>
      {finishedHardest && !study && (
        <p className="text-sm sm:text-base text-slate-600 max-w-xl">
          {tb('{part} was the trickiest part.', { part: finishedHardest.name })}{' '}
          <button className="underline text-cyan-700 hover:text-cyan-600 font-semibold"
            onClick={() => { cues.stop(); player.goToSlide(finishedHardest.index); }}>{t('Go over it again →')}</button>
        </p>
      )}
      {/* the lesson on its own: what to take home (the study has them on its last screen, after quiz 2) */}
      {!study && (
        <div className="w-full max-w-2xl text-left">
          {endFinn.caught > 0 && <FinnBadge caught={endFinn.caught} of={endFinn.of} />}
          <FamilyCard things={profile.familyThings} learnMore={profile.learnMore} />
        </div>
      )}
      {study ? (
        // the study: on to the second quiz
        <Link href={STUDIES[study.study ?? 1].path} onClick={() => cues.stop()} className="mt-2 px-10 py-5 rounded-2xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-2xl font-bold shadow-lg shadow-cyan-500/40 ring-4 ring-cyan-300/40" data-study-next>Continue to Quiz 2 →</Link>
      ) : (
      <div className="flex flex-wrap gap-3 justify-center">
        <button onClick={startOver} className="px-6 py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 font-semibold"><Icon name="start-over" /> {t('Start over')}</button>
        <Link href="/" onClick={() => cues.stop()} className="px-6 py-3 rounded-xl bg-slate-200 hover:bg-slate-300 font-semibold"><Icon name="home" /> {t('Back to home')}</Link>
      </div>
      )}
      {!study && <Link href={`/sources?lesson=${encodeURIComponent(deck.lessonId)}`} target="_blank" className="text-sm underline text-slate-500 hover:text-slate-700" data-end-sources>{profile.sources.length > 1 ? t('Where the lesson’s facts come from: all {n} sources', { n: profile.sources.length }) : t('Where the lesson’s facts come from: view sources')}</Link>}
    </div>
  );
}
