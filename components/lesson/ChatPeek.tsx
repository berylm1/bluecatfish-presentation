'use client';

import { Avatar, speakerOf, type Speaker } from '@/components/canvas/ClassChat';
import Icon from '@/components/Icon';
import type { LessonParts } from '@/components/lesson/useLesson';

/**
 * The chat's latest line under the slide, while the chat itself is put away: tap for the whole conversation.
 */
export default function ChatPeek({ lesson, layout }: Pick<LessonParts, 'lesson' | 'layout'>) {
  const { learnerName } = lesson;
  const { peekShown, lastChat, openChat, talking, chatUnread } = layout;
  return (
    <>
      {peekShown && lastChat && (() => {
        const who: Speaker = lastChat.kind === 'line' ? lastChat.who : 'professor';
        const text = lastChat.kind === 'slide' ? lastChat.lines[lastChat.lines.length - 1]?.text ?? '' : lastChat.text || 'thinking…';
        return (
          <button onClick={openChat} className="w-full max-w-3xl h-[3.25rem] flex items-center gap-2.5 px-3 rounded-xl bg-white/[0.06] hover:bg-white/10 border border-white/10 text-left text-sm" data-chat-peek aria-label="Open the class chat">
            <Avatar who={who} learnerName={learnerName.trim()} size={26} speaking={talking === who} />
            <span className="flex-1 min-w-0 line-clamp-2 leading-snug"><b className="font-semibold" style={{ color: who === 'professor' ? '#67e8f9' : speakerOf(who, learnerName.trim()).color }}>{speakerOf(who, learnerName.trim()).name}:</b> {text}</span>
            <span className="shrink-0 text-xs text-white/50"><Icon name="chat-bubble" />{chatUnread && <span className="ml-1 inline-block w-2 h-2 rounded-full bg-amber-400" />}</span>
          </button>
        );
      })()}
    </>
  );
}
