'use client';

import { Fragment } from 'react';
import Icon, { type IconName } from '@/components/Icon';
import { VOICE_SPEEDS, DEFAULT_VOLUME } from '@/lib/voiceSpeed';
import { SHOW_OPTION_ICONS } from '@/lib/settings';
import { t } from '@/lib/uiText';
import type { LessonParts } from '@/components/lesson/useLesson';
import type React from 'react';

/**
 * The Options button and its menu: the guide, voice speed, volume, the on/off switches, and the keyboard.
 * onGuide: opens the guide (absent: no guide in the menu)
 */
export default function OptionsMenu({ lesson, screen, speech, layout, onGuide }: Pick<LessonParts, 'lesson' | 'screen' | 'speech' | 'layout'> & { onGuide?: () => void }) {
  const { isStatic, study } = lesson;
  const {
    optionsRef, optionsOpen, setOptionsRoom, setOptionsOpen, interruptOn, cameraOn, classmateOn, soundsOn, chatOpen, voiceSpeed, optionsRoom,
    chooseSpeed, volume, lastVolume, chooseVolume, setInterruptOn, setCameraOn, setClassmateOn, toggleSounds, desk, setChatOpen, easierToSee,
    bigText, toggleSee, highContrast, calm, calmOffered, easyRead, easyReadOffered,
  } = screen;
  const { say } = speech;
  const { btn, label } = layout;
  return (
    <div className="relative" ref={optionsRef}>
      <button className={`${btn} ${optionsOpen ? 'bg-white/25' : ''}`} onClick={(e) => { const top = e.currentTarget.getBoundingClientRect().top; setOptionsRoom(window.innerWidth >= 640 && window.innerHeight > 500 ? Math.max(160, top - 16) : null); setOptionsOpen((o) => !o); }} aria-expanded={optionsOpen}
        title={t('Options')} aria-label={t('Options')} data-options>
        <Icon name="settings" /><span className={label}> {t('Options')}</span>
        {/* what's on, at a glance */}
        <span className="ml-1.5 text-xs opacity-80">{SHOW_OPTION_ICONS && ([interruptOn && 'microphone', cameraOn && 'camera', classmateOn && 'classmates', soundsOn && 'bell', chatOpen && 'chat-bubble'] as (IconName | false)[]).map((n) => n && <Icon key={n} name={n} className="mr-0.5" />)}{voiceSpeed !== 1 && ` ${voiceSpeed}×`}</span>
      </button>
      {optionsOpen && (
        <div className="absolute bottom-full mb-2 right-0 z-30 w-72 max-h-[calc(100dvh-5rem)] overflow-y-auto rounded-xl bg-slate-900/95 border border-white/15 shadow-2xl p-2 flex flex-col gap-1 max-sm:fixed max-sm:inset-x-2 max-sm:bottom-2 max-sm:mb-0 max-sm:w-auto max-sm:max-h-[80dvh] [@media(max-height:500px)]:fixed [@media(max-height:500px)]:top-2 [@media(max-height:500px)]:bottom-2 [@media(max-height:500px)]:right-2 [@media(max-height:500px)]:mb-0 [@media(max-height:500px)]:max-h-none [@media(max-height:500px)]:z-50 max-sm:z-50" role="menu" data-options-menu style={optionsRoom ? { maxHeight: optionsRoom } : undefined}>
          {/* What they can do (the page before the start, again) */}
          {onGuide && (
            <div className="pb-1 border-b border-white/10 mb-1"><button role="menuitem" onClick={() => { setOptionsOpen(false); onGuide(); }} data-open-guide
              className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-white/10 text-left">
              <span className="text-lg"><Icon name="help" /></span>
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-medium">{t('Guide')}</span>
                <span className="block text-[11px] text-white/55 leading-tight">{t('What you can do in the lesson')}</span>
              </span>
              <Icon name="chevron-right" size={12} className="opacity-60" />
            </button></div>
          )}
          {/* Voice speed: three steps, not a switch */}
          <div className="px-2.5 pt-1.5 pb-2 border-b border-white/10 mb-1">
            <span className="block text-sm font-medium" id="speed-label"><Icon name="speaker" /> {t('Voice speed')}</span>
            <div className="mt-1.5 grid grid-cols-3 gap-1 rounded-lg bg-white/10 p-0.5" role="radiogroup" aria-labelledby="speed-label">
              {VOICE_SPEEDS.map((v) => (
                <button key={v} role="radio" aria-checked={voiceSpeed === v} onClick={() => chooseSpeed(v)}
                  className={`rounded-md py-1 text-xs leading-tight ${voiceSpeed === v ? 'bg-white text-slate-900 font-semibold' : 'text-white/80 hover:bg-white/10'}`}>
                  {v < 1 ? t('Slower') : v > 1 ? t('Faster') : t('Normal')}
                  <span className="block text-[10px] opacity-70">{v}×</span>
                </button>
              ))}
            </div>
          </div>
          {/* Volume: how loud every voice is */}
          <div className="px-2.5 pt-1 pb-2.5 border-b border-white/10 mb-1" data-volume>
            <label className="block text-sm font-medium mb-1.5" htmlFor="lesson-volume">{t('Volume')}</label>
            <div className="flex items-center gap-2.5">
              {/* quiet / back to how loud it was */}
              <button type="button" onClick={() => { if (volume > 0) { lastVolume.current = volume; chooseVolume(0); } else chooseVolume(lastVolume.current || DEFAULT_VOLUME); }}
                className="w-8 h-8 shrink-0 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-base" aria-label={volume > 0 ? t('Mute') : t('Unmute')} title={volume > 0 ? t('Mute') : t('Unmute')}>
                <Icon name={volume === 0 ? 'speaker-off' : volume < 0.5 ? 'speaker-low' : 'speaker'} />
              </button>
              <input id="lesson-volume" type="range" min={0} max={100} step={5} value={Math.round(volume * 100)}
                onChange={(e) => chooseVolume(Number(e.target.value) / 100)}
                className="lesson-volume flex-1" style={{ '--v': `${Math.round(volume * 100)}%` } as React.CSSProperties} aria-valuetext={`${Math.round(volume * 100)} percent`} />
              <span className="w-10 text-right text-sm font-semibold tabular-nums">{Math.round(volume * 100)}%</span>
            </div>
          </div>
          {([
            ...(calmOffered ? [['calm', t('Calm mode'), t('Just you and the professor: no classmates, sounds or movement'), calm, () => toggleSee('lessonCalm')] as const] : []),
            ...(isStatic ? [] : [['microphone', t('Interrupt'), t('Talk over the professor any time (uses the microphone)'), interruptOn, () => {
              setInterruptOn((on) => !on);
              if (!interruptOn) say(t('Interrupt on: just start talking and the professor will finish the sentence and listen.'));
            }],
            ['camera', t('Camera'), t('Raise your hand to ask; the professor notices if you look lost or step away. Stays on this device.'), cameraOn, () => {
              setCameraOn((on) => !on);
              if (!cameraOn) say(t('Camera on: raise your hand to ask, and the professor notices if you look lost or step away. Nothing leaves your device.'));
            }]] as const),   // (static: nothing to interrupt or notice)
            // (not in the study: the group decides)
            ...(study || isStatic || calm ? [] : [['classmates', t('Classmates'), t('Maya, Finn and Leo: they ask questions, and Finn has a go at the hands-on activities'), classmateOn, () => setClassmateOn((v) => !v)] as const]),
            ...(calm ? [] : [['bell', t('Sounds'), t('Little sounds in the hands-on activities'), soundsOn, toggleSounds] as const]),
            ['chat-bubble', t('Class chat'), desk ? t('The conversation beside the slide') : t('The latest line under the slide (tap it for the whole chat)'), chatOpen, () => setChatOpen((v) => !v)],
            ...(easierToSee ? [
              ['text-size', t('Larger text'), t('Bigger words in the chat, the buttons and the questions'), bigText, () => toggleSee('lessonBigText')] as const,
              ['contrast', t('High contrast'), t('Stronger colours and outlines, easier to see'), highContrast, () => toggleSee('lessonHighContrast')] as const,
            ] : []),
            ...(easyReadOffered ? [['book', t('Easier reading'), t('More space between letters and lines, on a softer page'), easyRead, () => toggleSee('lessonEasyRead')] as const] : []),
          ] as const).map(([icon, name, hint, on, toggle]) => (
            <button key={name} role="menuitemcheckbox" aria-checked={on} onClick={toggle}
              className="flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-white/10 text-left">
              <span className="text-lg"><Icon name={icon as IconName} /></span>
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-medium">{name}</span>
                <span className="block text-[11px] text-white/55 leading-tight">{hint}</span>
              </span>
              <span className={`w-9 h-5 rounded-full p-0.5 transition-colors ${on ? 'bg-emerald-500' : 'bg-white/20'}`} aria-hidden>
                <span className={`block w-4 h-4 rounded-full bg-white transition-transform ${on ? 'translate-x-4' : ''}`} />
              </span>
            </button>
          ))}
          {easierToSee && (
            // The keyboard, as keys to look at (was one line: "Keys: Space pause or go on · → next part · …")
            <div className="px-2.5 pt-2 mt-1 border-t border-white/10" data-keys>
              <span className="block text-sm font-medium mb-1.5"><Icon name="keyboard" /> {t('Using the keyboard')}</span>
              <dl className="grid grid-cols-[auto_1fr] items-center gap-x-2.5 gap-y-1.5 text-xs text-white/80">
                {([
                  [['Space'], t('Pause, or carry on')],
                  [['→'], t('Skip ahead a little')],
                  [['←'], t('Go back a little')],
                  [['Shift', '→'], t('Next slide')],
                  [['Tab'], t('Move between buttons')],
                ] as const).map(([keys, what]) => (
                  <Fragment key={what}>
                    <dt className="flex items-center gap-1">
                      {keys.map((k, i) => (
                        <Fragment key={k}>
                          {i > 0 && <span className="text-white/50">+</span>}
                          <kbd className={`inline-flex items-center justify-center h-6 rounded-md border border-white/30 border-b-2 bg-white/10 px-1.5 font-sans text-[11px] font-semibold text-white ${k === 'Space' ? 'min-w-[4.5rem]' : 'min-w-6'}`}>{k === 'Space' ? <span>{t('space')}</span> : k}</kbd>
                        </Fragment>
                      ))}
                    </dt>
                    <dd>{what}</dd>
                  </Fragment>
                ))}
              </dl>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
