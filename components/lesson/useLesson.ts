'use client';

import { useLessonSetup } from '@/components/lesson/hooks/useLessonSetup';
import { useLessonMemory } from '@/components/lesson/hooks/useLessonMemory';
import { useLessonSettings } from '@/components/lesson/hooks/useLessonSettings';
import { usePlayback } from '@/components/lesson/hooks/usePlayback';
import { useStudyRecord } from '@/components/lesson/hooks/useStudyRecord';
import { useConfusion } from '@/components/lesson/hooks/useConfusion';
import { useProgress } from '@/components/lesson/hooks/useProgress';
import { useChatLog } from '@/components/lesson/hooks/useChatLog';
import { useSpeaking } from '@/components/lesson/hooks/useSpeaking';
import { useFloor } from '@/components/lesson/hooks/useFloor';
import { useAnythingElse } from '@/components/lesson/hooks/useAnythingElse';
import { useAnswers } from '@/components/lesson/hooks/useAnswers';
import { useQuestionBank } from '@/components/lesson/hooks/useQuestionBank';
import { useClassQuestions } from '@/components/lesson/hooks/useClassQuestions';
import { useClassmates } from '@/components/lesson/hooks/useClassmates';
import { useExplainToFinn } from '@/components/lesson/hooks/useExplainToFinn';
import { useSectionCheck } from '@/components/lesson/hooks/useSectionCheck';
import { useTopicEnd } from '@/components/lesson/hooks/useTopicEnd';
import { useAsking } from '@/components/lesson/hooks/useAsking';
import { useLessonEnd } from '@/components/lesson/hooks/useLessonEnd';
import { useCheckIns } from '@/components/lesson/hooks/useCheckIns';
import { useCamera } from '@/components/lesson/hooks/useCamera';
import { useHandsOn } from '@/components/lesson/hooks/useHandsOn';
import { useGuessFirst } from '@/components/lesson/hooks/useGuessFirst';
import { useMoves } from '@/components/lesson/hooks/useMoves';
import { useLessonMap } from '@/components/lesson/hooks/useLessonMap';
import { useStartLesson } from '@/components/lesson/hooks/useStartLesson';
import { useLessonLayout } from '@/components/lesson/hooks/useLessonLayout';

/**
 * The running lesson, put together from its parts (components/lesson/hooks, one file each: what it does is at its top).
 *
 * They run in this order, and each gets the earlier parts it uses, so what a part depends on is on its line here. To
 * find something: the part's name says what it's about, and every name in a part's file says which part it came from
 * (`const { deck } = lesson;`). What an earlier part needs from a later one goes through `now` (useLessonMemory).
 * The page's pieces (components/lesson/*.tsx) get the same parts.
 */
export function useLesson(props: Parameters<typeof useLessonSetup>[0]) {
  const lesson = useLessonSetup(props);
  const now = useLessonMemory();
  const screen = useLessonSettings({ lesson });
  const play = usePlayback({ lesson, now, screen });
  useStudyRecord({ lesson, now, play });
  const conf = useConfusion({ lesson, now, play });
  const progress = useProgress({ lesson, now, play, conf });
  const chatLog = useChatLog({ lesson, now, screen, play });
  const speech = useSpeaking({ lesson, now, screen, play, conf, chatLog });
  const floor = useFloor({ now, chatLog });
  const more = useAnythingElse({ lesson, now, screen, play });
  const answers = useAnswers({ lesson, now, screen, play, conf, chatLog, speech, floor, more });
  const bank = useQuestionBank({ lesson, now, play, speech, answers });
  const classTalk = useClassQuestions({ lesson, now, screen, play, chatLog, speech, more, answers, bank });
  const mates = useClassmates({ lesson, now, screen, play, conf, chatLog, speech, bank });
  const explain = useExplainToFinn({ lesson, now, screen, play, conf, speech, mates });
  const section = useSectionCheck({ lesson, now, screen, play, conf, chatLog, speech, floor, answers, bank, mates });
  const topicEnd = useTopicEnd({ lesson, now, screen, play, conf, chatLog, speech, answers, bank, mates, explain, section });
  const mic = useAsking({ lesson, now, screen, play, conf, chatLog, speech, floor, more, answers, bank, classTalk, section });
  const end = useLessonEnd({ lesson, now, play });
  const check = useCheckIns({ lesson, now, screen, play, conf, chatLog, speech, mates, mic });
  const cam = useCamera({ lesson, now, screen, play, chatLog, floor, mic, check });
  const hands = useHandsOn({ lesson, now, screen, play, conf, chatLog, speech, answers });
  const guess = useGuessFirst({ lesson, now, screen, play, chatLog });
  const moves = useMoves({ lesson, now, play, conf, chatLog, speech, floor, answers, section });
  const places = useLessonMap({ lesson, now, play, conf, answers, moves });
  const begin = useStartLesson({ lesson, now, screen, play, conf, progress, chatLog, floor, answers, bank, mates, section, topicEnd, mic, end, check, hands, guess });
  const layout = useLessonLayout({ lesson, now, screen, play, chatLog });

  return { lesson, now, screen, play, conf, progress, chatLog, speech, floor, more, answers, bank, classTalk, mates, explain, section, topicEnd, mic, end, check, cam, hands, guess, moves, places, begin, layout };
}
export type LessonParts = ReturnType<typeof useLesson>;
