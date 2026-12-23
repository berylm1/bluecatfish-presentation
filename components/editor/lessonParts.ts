import type { IconName } from '@/components/Icon';

/*
 * The lesson's settings, in six parts. Each is a button in the editor's top bar (TopBar.tsx) that opens it in the side
 * panel (LessonPanel.tsx). (Was: one "Lesson settings" button, and the six as folding parts inside it.)
 */
export type LessonPart = 'basics' | 'who' | 'made' | 'teacher' | 'ending' | 'sources';
export const LESSON_PARTS: { id: LessonPart; icon: IconName; name: string; title: string; about: string }[] = [
  { id: 'basics', icon: 'book', name: 'Lesson', title: 'The lesson', about: 'Its name, its one line, its subject and what it’s about' },
  { id: 'who', icon: 'people', name: 'Who it’s for', title: 'Who it’s for', about: 'Ages, language, what they already know, and the goals' },
  { id: 'made', icon: 'settings', name: 'How it’s made', title: 'How it’s made', about: 'Where its facts come from, its knowledge bases, math on the slides, how long it is' },
  { id: 'teacher', icon: 'person', name: 'Teacher', title: 'The teacher and the class', about: 'The teacher’s name, picture and voice, and what the class does (Finn, guiding questions, worked examples)' },
  { id: 'ending', icon: 'flag', name: 'Ending', title: 'The end of the lesson', about: 'The last words, the quiz, and 3 things to tell your family' },
  { id: 'sources', icon: 'link', name: 'Sources', title: 'Sources', about: 'Shown on the lesson’s sources page and in the PDF' },
];
