'use client';

import VariantOverlay from '@/components/canvas/VariantOverlay';
import { CLASSMATES } from '@/lib/classmates';
import Icon from '@/components/Icon';
import { areaIds } from '@/lib/canvas/together';
import { MORPH_HELPERS } from '@/lib/settings';
import { t } from '@/lib/uiText';
import { typeset } from '@/lib/mathText';
import type { LessonParts } from '@/components/lesson/useLesson';

/**
 * The short questions and buttons that come up over the slide: back to the lesson, how did that section go, see it a
 * different way, anything else, the professor's check-in, your turn (hands-on), and who has a question.
 */
export default function SlidePrompts({ now, play, more, answers, classTalk, section, mic, check, hands, layout, guess }: Pick<LessonParts, 'now' | 'play' | 'more' | 'answers' | 'classTalk' | 'section' | 'mic' | 'check' | 'hands' | 'layout' | 'guess'>) {
  const { yourTurn, classmateSaying } = now;
  const { variant, selfCheck } = play;
  const { moreOffer, moreChips, askAnother, endMore } = more;
  const { closeVariant } = answers;
  const { tellMore } = classTalk;
  const { closedByLearner, answerSelfCheck, replayOffer, answerReplay } = section;
  const { micStatus, talk, askingHelp } = mic;
  const { answerCheckInButton } = check;
  const { skipActivity, ladder } = hands;
  const { hint } = ladder;
  const { sideDock } = layout;
  return (
    <>
      {variant && !MORPH_HELPERS && <VariantOverlay variant={variant} onDone={closeVariant} />}
      {variant && MORPH_HELPERS && (
        <button
          onClick={() => { closedByLearner.current = true; closeVariant(); }}
          className="absolute bottom-3 right-3 z-20 px-4 py-2 rounded-full bg-cyan-500 hover:bg-cyan-400 text-slate-900 text-sm font-semibold shadow-lg"
          aria-label={variant.variant === 'answer' || variant.variant === 'board' ? t('Back to the lesson') : t('Got it, back to the lesson →')} data-run-on
        >
          {variant.variant === 'answer' || variant.variant === 'board' ? t('Back to the lesson →') : t('Got it, back to the lesson →')}
        </button>
      )}
      {selfCheck && !variant && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm rounded-2xl" role="dialog" aria-label={t('How did that go?')}>
          <div className="bg-white text-slate-900 rounded-2xl p-8 text-center shadow-2xl">
            <h3 className="text-2xl font-bold mb-6">{t('How did that section go?')}</h3>
            <div className="flex gap-4 justify-center">
              {([['got', 'smile', 'Got it'], ['kind', 'meh', 'Kind of'], ['lost', 'frown', 'Lost me']] as const).map(([r, emoji, label]) => (
                <button key={r} onClick={() => answerSelfCheck(r)} className="flex flex-col items-center gap-1 px-5 py-4 rounded-xl border-2 border-slate-200 hover:border-cyan-500 hover:bg-cyan-50">
                  <span className="text-4xl text-slate-700"><Icon name={emoji} /></span>
                  <span className="font-semibold">{t(label)}</span>
                  <kbd className="text-[10px] text-slate-400 font-mono">{r === 'got' ? 1 : r === 'kind' ? 2 : 3}</kbd>
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-500 mt-4">{t('Or just say it (or press 1, 2 or 3).')}</p>
          </div>
        </div>
      )}
      {/* Low-key, like "Is Finn right?": a pill at the bottom of the slide (was: a blurred pop-up over the slide) */}
      {replayOffer && !variant && !selfCheck && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 px-4 py-2 rounded-full bg-slate-900/90 text-white text-sm shadow-lg whitespace-nowrap max-sm:whitespace-normal max-sm:flex-wrap max-sm:justify-center max-sm:rounded-2xl max-sm:w-[94%] max-sm:bottom-2" role="dialog" aria-label="See it a different way?">
          <span>{t('See that part a different way?')}</span>
          <button className="px-3 py-1 rounded-full bg-cyan-500 hover:bg-cyan-400 text-slate-900 font-semibold" onClick={() => answerReplay(true, 'button')}>{t('Yes, show me')}</button>
          <button className="px-3 py-1 rounded-full bg-white/15 hover:bg-white/25" onClick={() => answerReplay(false, 'button')} data-run-on>{t('No, keep going')}</button>
          <button className={`w-8 h-8 rounded-full ${micStatus === 'listening' ? 'bg-red-500 animate-pulse' : 'bg-white/15 hover:bg-white/25'}`}
            onClick={() => talk()} disabled={micStatus === 'processing'} title={t('Or say it: “yes” or “no”')} aria-label={micStatus === 'listening' ? t('Listening') : t('Or say it')}>
            {micStatus === 'listening' ? '●' : <Icon name="microphone" />}
          </button>
        </div>
      )}
      {/* "Tell me more" on each question of a "Your questions" slide (top right of its area) */}
      {moreOffer === 'asked' && !selfCheck && variant?.variant === 'answer' && moreChips.some((c) => c.area !== undefined) && moreChips.map((c) => {
        if (c.area === undefined) return null;
        const lab = variant.slide?.elements.find((e) => e.id === areaIds(c.area!).label);
        if (!lab) return null;
        return (
          <button key={c.key} onClick={() => void tellMore(c.key)} data-tell-more={c.area}
            className="absolute z-20 -translate-x-full -translate-y-[115%] whitespace-nowrap px-2.5 py-1 rounded-full bg-cyan-500/90 hover:bg-cyan-400 text-slate-950 text-xs font-semibold shadow-md inline-flex items-center gap-1 animate-[fade-in_300ms_ease]"
            style={{ left: `${lab.x + lab.w}%`, top: `${lab.y}%` }} aria-label={`Tell me more: ${c.label}'s question`}>
            <Icon name="plus" /> {t('Tell me more')}
          </button>
        );
      })}
      {moreOffer && !selfCheck && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 px-4 py-2 rounded-full bg-slate-900/90 text-white text-sm shadow-lg whitespace-nowrap max-sm:whitespace-normal max-sm:flex-wrap max-sm:justify-center" role="dialog" aria-label="Anything else?">
          <span>{moreOffer === 'waiting' ? t('Go ahead: say it or type it') : t('Anything else?')}</span>
          {moreOffer === 'asked' && moreChips.length === 1 && moreChips[0].area === undefined && (
            <button className="px-3 py-1 rounded-full bg-white/15 hover:bg-white/25 inline-flex items-center gap-1" onClick={() => void tellMore(moreChips[0].key)}><Icon name="plus" /> {t('Tell me more')}</button>
          )}
          {moreOffer === 'asked' && <button className="px-3 py-1 rounded-full bg-white/15 hover:bg-white/25" onClick={askAnother}>{t('Ask another')}</button>}
          <button className="px-3 py-1 rounded-full bg-cyan-500 hover:bg-cyan-400 text-slate-900 font-semibold" onClick={() => endMore(true, 'button')} data-run-on>{t('Go on')}</button>
        </div>
      )}
      {askingHelp && !variant && !selfCheck && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 px-4 py-2 rounded-full bg-slate-900/90 text-white text-sm shadow-lg" role="dialog" aria-label="The professor is checking in">
          <span>{askingHelp === 'confused' ? t('Another way to see it?') : t('Pick up the pace?')}</span>
          <button className="px-3 py-1 rounded-full bg-cyan-500 hover:bg-cyan-400 font-semibold" onClick={() => answerCheckInButton(true)}>
            {askingHelp === 'confused' ? t('Yes, show me') : t('Yes')}
          </button>
          <button className="px-3 py-1 rounded-full bg-white/15 hover:bg-white/25" onClick={() => answerCheckInButton(false)} data-run-on>{t('No thanks')}</button>
        </div>
      )}
      {/* Under the slide, in the gap above the buttons (was: on the slide's top-left, over its title) */}
      {yourTurn && !variant && !selfCheck && (
        <div className={`absolute top-full left-1/2 -translate-x-1/2 mt-1 z-20 flex items-center gap-2 pl-4 pr-1 py-1 rounded-full bg-cyan-950/90 border border-cyan-300/30 text-white text-sm shadow-lg whitespace-nowrap
          [@media(max-height:500px)]:fixed [@media(max-height:500px)]:top-2 [@media(max-height:500px)]:right-2 [@media(max-height:500px)]:left-auto [@media(max-height:500px)]:translate-x-0 [@media(max-height:500px)]:mt-0${sideDock ? ' [@media(max-height:500px)]:!left-2 [@media(max-height:500px)]:!right-auto' : ''}`} role="status" data-your-turn>
          <span><Icon name="hands-on-activity" /> {t('Your turn: try it on the slide')}</span>
          {ladder.canHint && (
            <button className="px-3 py-1 rounded-full bg-amber-300 hover:bg-amber-200 text-slate-900 font-semibold inline-flex items-center gap-1 disabled:opacity-60" onClick={() => ladder.askHint()} disabled={!!hint && !hint.text} data-hint-button>
              <Icon name="lightbulb" /> {!hint?.text || hint.top ? t('Hint') : hint.step === 'small' ? t('Bigger hint') : t('Explain it')}
            </button>
          )}
          <button className="px-3 py-1 rounded-full bg-white/15 hover:bg-white/25" onClick={skipActivity} data-skip>{t('Skip')}</button>
        </div>
      )}
      {/* Guess first: their guess, while the professor comes back to it */}
      {guess.guessRecalled && !variant && (
        <div className="absolute bottom-full translate-y-6 max-sm:translate-y-2 left-1/2 -translate-x-1/2 z-20 w-max max-w-[92%] px-4 py-2 rounded-2xl bg-violet-50 border-2 border-violet-300 text-slate-900 shadow-xl text-base animate-[fade-in_300ms_ease_both]" role="status" data-guess-recalled>
          <span className="font-semibold text-violet-800">{t('Your guess')}:</span> {typeset(guess.guessRecalled.guess)}
        </div>
      )}
      {/* The hint, across the slide's top edge (it grows upwards: the title and the box stay clear) */}
      {hint && !variant && !selfCheck && (
        <div className="absolute bottom-full translate-y-6 max-sm:translate-y-2 left-1/2 -translate-x-1/2 z-20 w-max max-w-[92%] flex items-start gap-2 pl-4 pr-1.5 py-2 rounded-2xl bg-amber-50 border-2 border-amber-300 text-slate-900 shadow-xl animate-[fade-in_300ms_ease_both]" role="status" data-hint-card={hint.step}>
          <span className="text-amber-600 text-lg leading-6"><Icon name="lightbulb" /></span>
          <p className="text-base leading-6 font-medium text-balance">
            {hint.text ? <>{hint.label && <b className="font-bold">{typeset(hint.label)}: </b>}{typeset(hint.text)}</> : t('Thinking of a hint…')}
          </p>
          <button className="shrink-0 w-7 h-7 -mt-0.5 rounded-full text-slate-600 hover:bg-amber-200" onClick={ladder.closeHint} aria-label={t('Close the hint')}>✕</button>
        </div>
      )}
      {/* top-left: the bottom of the slide is where hands-on boxes have their controls (was: Finn's chip covered the slider) */}
      <div className="absolute top-3 left-3 z-20 flex flex-col items-start gap-1.5 pointer-events-none">
        {classmateSaying && (
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full text-white text-sm font-semibold shadow-lg animate-pulse" style={{ background: CLASSMATES[classmateSaying].color }} role="status">
            <Icon name="raised-hand" /> {CLASSMATES[classmateSaying].name} {yourTurn ? 'is having a go…' : 'asks…'}
          </div>
        )}
      </div>
    </>
  );
}
