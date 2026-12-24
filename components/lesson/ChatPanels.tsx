'use client';

import ClassChat, { ClassmatesPanel } from '@/components/canvas/ClassChat';
import type { LessonParts } from '@/components/lesson/useLesson';

/**
 * The class chat and the classmates: beside the slide when there is room, else pull-outs from the left and right.
 */
export default function ChatPanels({ lesson, screen, play, chatLog, mic, layout }: Pick<LessonParts, 'lesson' | 'screen' | 'play' | 'chatLog' | 'mic' | 'layout'>) {
  const { learnerName, isStatic, matesAllowed } = lesson;
  const { wide, setChatOpen, pulled, setPulled } = screen;
  const { player, tutor } = play;
  const { chat, pendingWho } = chatLog;
  const { handleText } = mic;
  const { chatDocked, sideDock, liveSlide, talking, matesDocked } = layout;
  return (
    <>
      {chatDocked ? (
        <ClassChat compact={sideDock} className={sideDock ? 'fixed top-1.5 bottom-1.5 right-1.5 z-30 w-[32vw]' : `fixed top-3 bottom-3 z-30 w-[22rem] ${wide ? 'left-3' : 'right-3'}`} entries={chat} learnerName={learnerName.trim()} liveSlide={liveSlide}
          getAudio={player.getAudio} thinking={pendingWho ?? (tutor.thinking ? 'professor' : null)} speaking={talking} onSend={isStatic ? undefined : handleText} mates={matesAllowed} onClose={() => setChatOpen(false)} />
      ) : (
        <div className={`fixed inset-y-0 left-0 z-50 w-[min(22rem,90vw)] p-2 transition-transform duration-300 ${pulled === 'chat' ? 'translate-x-0' : '-translate-x-[105%]'}`}
          inert={pulled !== 'chat'} data-pullout="chat">
          <ClassChat className="h-full" solid entries={chat} learnerName={learnerName.trim()} liveSlide={liveSlide}
            getAudio={player.getAudio} thinking={pendingWho ?? (tutor.thinking ? 'professor' : null)} speaking={talking} onSend={isStatic ? undefined : handleText} mates={matesAllowed} onClose={() => setPulled(null)} closeLabel="Put the chat away" />
        </div>
      )}
      {!matesAllowed ? null : matesDocked ? (
        <ClassmatesPanel className="fixed top-3 bottom-3 right-3 z-30 w-[18rem]" entries={chat} speaking={talking} />
      ) : (
        <div className={`fixed inset-y-0 right-0 z-50 w-[min(20rem,88vw)] p-2 transition-transform duration-300 ${pulled === 'mates' ? 'translate-x-0' : 'translate-x-[105%]'}`}
          inert={pulled !== 'mates'} data-pullout="mates">
          <ClassmatesPanel className="h-full" solid entries={chat} speaking={talking} onClose={() => setPulled(null)} />
        </div>
      )}
    </>
  );
}
