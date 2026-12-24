'use client';

import { useMemo } from 'react';
import type { Speaker } from '@/components/canvas/ClassChat';
import { helperSlide, focusSlide } from '@/lib/canvas/morph';
import { isIntroId } from '@/lib/canvas/intro';
import { MORPH_HELPERS } from '@/lib/settings';
import { slideEntryAt } from '@/lib/lesson/playing';
import type { Lesson } from '@/components/lesson/hooks/useLessonSetup';
import type { Memory } from '@/components/lesson/hooks/useLessonMemory';
import type { Screen } from '@/components/lesson/hooks/useLessonSettings';
import type { Playback } from '@/components/lesson/hooks/usePlayback';
import type { ChatLog } from '@/components/lesson/hooks/useChatLog';
import type React from 'react';

/**
 * How the page is laid out right now: which slide shows, where the chat and the classmates go, and the buttons' look.
 */
export function useLessonLayout({ lesson, now, screen, play, chatLog }: { lesson: Lesson; now: Memory; screen: Screen; play: Playback; chatLog: ChatLog }) {
  const { deck } = lesson;
  const { classmateSaying, yourTurn } = now;
  const { sideways, chatOpen, desk, wide, pulled, shortScreen, setChatOpen, setPulled } = screen;
  const { player, variant, cues, tutor } = play;
  const { chat, chatSeenId, matesSeenId } = chatLog;

  // What the slide shows right now: the slide, the helper it morphed into, or
  // the element being explained, focused and in plain words
  const baseSlide = deck.slides[player.slideIndex];
  const focusId = player.mode === 'plain' ? player.activeId : null;
  const shownSlide = useMemo(() => {
    if (!MORPH_HELPERS || !baseSlide) return baseSlide;
    if (variant?.slide) return variant.slide;   // the slide's own helper
    if (variant) return helperSlide(baseSlide, variant);
    // (never for a topic introduction: it isn't on the slide, so there's nothing to focus)
    if (player.mode === 'plain') return isIntroId(focusId) ? baseSlide : focusSlide(baseSlide, focusId) ?? baseSlide;
    return baseSlide;
  }, [baseSlide, variant, player.mode, focusId]);
  const sideDock = sideways && chatOpen && !desk;   // (a phone turned sideways, with the class chat on the right)
  // (sideways: each button fills its place in the two rows, its name beside the icon, smaller)
  const btn = sideDock
    ? 'w-full h-8 px-1 flex items-center justify-center gap-0.5 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] leading-[1.1] font-medium transition-colors disabled:opacity-40'
    : 'px-2.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-sm font-medium transition-colors disabled:opacity-40 max-sm:min-w-11 max-sm:min-h-11 max-sm:inline-flex max-sm:items-center max-sm:justify-center max-sm:text-lg';
  const group = 'flex items-center gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/10';
  // a button's name: hidden (but read out) on a phone, and on a phone turned sideways
  const label = sideDock ? '' : 'max-sm:sr-only [@media(max-height:500px)]:sr-only';

  // The class chat and the classmates: beside the slide when there's room (the chat on the right; on a wide
  // screen the chat on the left and the classmates on the right), else pull-outs from the left and right
  const chatDocked = (desk || sideways) && chatOpen;
  const matesDocked = wide && chatOpen;
  const chatShown = chatDocked || pulled === 'chat';
  const matesShown = matesDocked || pulled === 'mates';
  const talking: Speaker | null = classmateSaying ?? (cues.saying || tutor.speaking || ['playing', 'finishing'].includes(player.status) ? 'professor' : null);
  const lastChat = chat[chat.length - 1];
  const slideEntry = chat[slideEntryAt(chat)];
  const liveSlide = slideEntry?.kind === 'slide' && slideEntry.slide === player.slideIndex && !variant ? slideEntry.id : null;
  const chatUnread = !chatShown && chat.some((e) => e.id > chatSeenId && e.kind !== 'slide');
  const matesUnread = !matesShown && chat.some((e) => e.id > matesSeenId && e.kind === 'line' && e.who !== 'professor' && e.who !== 'you');
  // The chat's latest line under the slide, when the chat isn't showing (tap it for the whole chat)
  const peekShown = !chatShown && (desk || chatOpen) && player.status !== 'finished' && !(shortScreen && yourTurn) && !!lastChat;
  const openChat = () => { if (desk || sideways) setChatOpen(true); else setPulled('chat'); };
  const mainStyle = {
    ...(sideDock ? { '--slide-max-w': 'calc(68vw - 0.75rem)', '--slide-chrome': '72px', rowGap: '0.25rem', paddingTop: '0.125rem', paddingBottom: '0.125rem' }
      : chatDocked ? { '--slide-max-w': wide ? 'calc(100vw - 40rem - 4.5rem)' : 'calc(100vw - 22rem - 3rem)' } : {}),
    '--peek-h': peekShown ? '3.75rem' : '0px',
    paddingLeft: sideDock ? '0.25rem' : chatDocked && wide ? 'calc(22rem + 1.5rem)' : undefined,
    paddingRight: sideDock ? 'calc(32vw + 0.5rem)' : chatDocked ? (wide ? 'calc(18rem + 1.5rem)' : 'calc(22rem + 1.5rem)') : undefined,
  } as unknown as React.CSSProperties;
  // (sideways with the chat docked: the top row thinner, so the slide gets the height)
  const edgeBtn = (sideDock ? 'relative px-2 py-0 leading-tight !text-[10px] ' : 'relative px-2.5 py-1 ') + 'max-sm:w-8 max-sm:h-8 max-sm:px-0 max-sm:text-base rounded-md text-xs text-white/60 hover:text-white hover:bg-white/10 transition-colors normal-case tracking-normal';
  const dot = <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-amber-400 ring-2 ring-slate-900" aria-label="new" />;

  return {
    shownSlide, sideDock, btn, group, label, chatDocked, matesDocked, chatShown, matesShown, talking, lastChat, liveSlide, chatUnread, matesUnread,
    peekShown, openChat, mainStyle, edgeBtn, dot,
  };
}
export type Layout = ReturnType<typeof useLessonLayout>;
