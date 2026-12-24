'use client';

import MicMeter from '@/components/canvas/MicMeter';
import Icon, { type IconName } from '@/components/Icon';
import { SHOW_NEXT_SLIDE, SHOW_REPEAT } from '@/lib/settings';
import { t } from '@/lib/uiText';
import type { LessonParts } from '@/components/lesson/useLesson';
import OptionsMenu from '@/components/lesson/OptionsMenu';

/**
 * The buttons in three groups (moving through the lesson, help, asking), then Options. On a phone, or a phone turned
 * sideways, just the icons (the names are still there for screen readers).
 * (sideways with the chat docked: the buttons, named, in two rows of four under the slide)
 */
export default function LessonControls(parts: LessonParts) {
  const { deck, isStatic, study } = parts.lesson;
  const { yourTurn } = parts.now;
  const { interruptOn, phonePortrait, cameraOn, setGuideOpen } = parts.screen;
  const { player, alwaysSimpler, typed, setTyped } = parts.play;
  const { feel } = parts.conf;
  const { switchSimpler } = parts.speech;
  const { confused } = parts.answers;
  const { handleText, micStatus, pressAsk, releaseAsk, holdHint, levelRef } = parts.mic;
  const { mood } = parts.check;
  const { emotionError, presenceError, emotionReady, present } = parts.cam;
  const { goBack, resumeLesson, skipTo, canSkipPart } = parts.moves;
  const { btn, label, sideDock, group, chatDocked } = parts.layout;
  const ctl = (icon: IconName, name: string, props: { onClick: () => void; disabled?: boolean; title?: string }) => (
    <button className={btn} onClick={props.onClick} disabled={props.disabled} title={props.title ?? name} aria-label={name} data-ctl={icon}>
      <Icon name={icon} /><span className={label}> {name}</span>
    </button>
  );
  const openGuide = () => { const wasPlaying = player.status === 'playing'; if (wasPlaying) player.pause(); setGuideOpen({ wasPlaying }); };
  return (
    <div className={sideDock ? 'grid grid-flow-col auto-cols-fr gap-1 [&>[role=group]]:contents'
      : 'flex flex-wrap items-center justify-center gap-2'} style={sideDock ? { width: 'calc(68vw - 0.75rem)', marginTop: '0.25rem' } : undefined} data-bubble-avoid>
      <div className={group} role="group" aria-label="Move through the lesson">
        {ctl('back', t('Back'), { onClick: goBack, title: 'Back to the start of this part (again: the part before)' })}
        {/* (no Resume while it's the learner's turn: the hands-on box moves the lesson on. Was: a greyed-out ▶ Resume) */}
        {player.status === 'paused'
          ? !yourTurn && ctl('play', t('Resume'), { onClick: resumeLesson })
          : ctl('pause', t('Pause'), { onClick: player.pause, disabled: player.status === 'finished' })}
        {ctl('next', t('Next'), { onClick: () => skipTo(player.nextClip), disabled: !canSkipPart, title: deck.ui ? t('Next') : canSkipPart ? 'On to the next part' : 'Once this part has played' })}
        {SHOW_NEXT_SLIDE && ctl('next', t('Next slide'), { onClick: () => skipTo(player.nextSlide, false) })}
      </div>
      <div className={group} role="group" aria-label="Help">
        {SHOW_REPEAT && ctl('repeat', t('Repeat'), { onClick: () => { feel('again'); player.repeat(); } })}
        {!isStatic && (alwaysSimpler === null ? ctl('simpler', t('Simpler words'), { onClick: () => handleText('simpler please'), title: deck.ui ? t('Simpler words') : 'This part again, said in simpler words' }) : (
          // (simpler words that stick: a little switch under the button, to turn it off, or on again; on a short screen, on top of it)
          <span className="relative inline-flex flex-col items-stretch">
            {ctl('simpler', t('Simpler words'), { onClick: () => handleText('simpler please'), title: deck.ui ? t('Simpler words') : 'This part again, said in simpler words' })}
            <button role="switch" aria-checked={alwaysSimpler} onClick={switchSimpler} data-always-simpler
              title={alwaysSimpler ? t('Simpler words for the rest of the lesson: on (click to switch off)') : t('Simpler words for the rest of the lesson: off (click to switch on)')}
              className="absolute left-1/2 -translate-x-1/2 -bottom-2.5 [@media(max-height:500px)]:bottom-auto [@media(max-height:500px)]:-top-2.5 z-10 flex items-center gap-1 px-1.5 py-[1px] rounded-full bg-slate-800 ring-1 ring-white/20 text-[10px] leading-none text-white/85 whitespace-nowrap hover:bg-slate-700">
              <span className={`relative w-5 h-2.5 rounded-full transition-colors ${alwaysSimpler ? 'bg-cyan-400' : 'bg-white/25'}`} aria-hidden>
                <span className={`absolute top-[1px] w-2 h-2 rounded-full bg-white transition-all ${alwaysSimpler ? 'left-[11px]' : 'left-[1px]'}`} />
              </span>
              {t('Always simpler')}
            </button>
          </span>
        ))}
        {!isStatic && ctl('confused', sideDock ? t('Another way') : t('Show another way'), { onClick: () => confused(), title: deck.ui ? t('Show another way') : 'A different slide that explains this part another way' })}
      </div>
      {/* (static: no asking) */}
      {!isStatic && <div className={group} role="group" aria-label="Ask the professor">
      {/* Hold to talk: press, say it, let go (a quick tap isn't sent: "Hold to talk"). Its own colour: the way to talk to the class */}
      <span className={sideDock ? 'relative flex' : 'relative inline-flex'}>
        <button
          className={`${btn} select-none touch-none ${micStatus === 'listening' ? '!bg-red-500/85 hover:!bg-red-500 !text-white' : '!bg-cyan-500/90 hover:!bg-cyan-400 !text-slate-950 font-semibold'}`}
          onPointerDown={(e) => { e.currentTarget.setPointerCapture?.(e.pointerId); pressAsk(); }}
          onPointerUp={releaseAsk} onPointerCancel={releaseAsk} onLostPointerCapture={releaseAsk}
          onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); pressAsk(); } }}
          onKeyUp={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); releaseAsk(); } }}
          onContextMenu={(e) => e.preventDefault()}
          disabled={micStatus === 'processing'}
          aria-label={micStatus === 'listening' ? t('Listening… let go to send') : t('Hold to ask')}
          title="Hold to talk: press, say it, let go"
        >
          {micStatus === 'listening' ? <>●<span className={label}> {t('Listening… let go to send')}</span></> : micStatus === 'processing' ? '…' : <><Icon name="microphone" /><span className={label}> {t('Hold to ask')}</span></>}
        </button>
        {holdHint && (
          <span role="status" className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 whitespace-nowrap rounded-lg bg-slate-900/95 px-2.5 py-1 text-xs text-white shadow-lg animate-[fade-in_200ms_ease]">
            {holdHint}
          </span>
        )}
      </span>
      {(interruptOn || micStatus === 'listening') && <MicMeter levelRef={levelRef} listening={micStatus === 'listening'} />}
      {/* (with the class chat beside the slide, its own box is where to type) */}
      {!chatDocked && <form
        onSubmit={(e) => { e.preventDefault(); if (typed.trim()) handleText(typed); setTyped(''); }}
        className="flex"
      >
        <input
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          placeholder={phonePortrait ? t('Ask a question…') : t('Ask a question, or "next"…')}
          maxLength={500}
          className="px-3 py-2 rounded-l-lg bg-white/10 placeholder:text-white/40 text-sm outline-none focus:bg-white/15 w-44 max-sm:w-36"
        />
        <button className="px-3 py-2 rounded-r-lg bg-cyan-500/80 hover:bg-cyan-500 text-sm font-medium">{t('Send')}</button>
      </form>}
      </div>}
      {cameraOn && !sideDock && (
        <span className="text-xs text-white/70">
          {emotionError || presenceError ? `camera unavailable (${emotionError || presenceError})` : !emotionReady ? 'starting…' : present ? 'here' : 'away'}
          {mood && ` · ${mood === 'confused' ? 'puzzled' : mood === 'bored' ? 'quiet' : 'watching'}`}
        </span>
      )}
      {/* What they can do (the page before the start, again): in Options. In the study it stays a button of its own, so
          everyone in the study has the same lesson page */}
      {study && <button className={btn} aria-label="What you can do" title="What you can do in the lesson" onClick={openGuide}>
        <Icon name="help" /><span className={label}> {t('Guide')}</span>
      </button>}
      {/* The on/off switches, in one menu (was: five more buttons, so the controls took two rows) */}
      <OptionsMenu {...parts} onGuide={study ? undefined : openGuide} />
    </div>
  );
}
