/*
 * The words on the lesson's buttons and boxes, in the lesson's language. Each is written here in English, and shown
 * through t(): an English lesson (Blue Catfish among them) shows them exactly as written; a lesson in another
 * language carries its own copy of this list, translated once by the AI when the lesson is prepared (lib/canvas/
 * prepare.ts, Deck.ui), and t() shows that. A word missing from the copy is shown in English.
 *
 * Adding a word: put it in UI_STRINGS and show it with t('…'). The lesson's copy is made again on its next save.
 * {name} in a string is filled in by t('…', { name }): the translation keeps it.
 */

export const UI_STRINGS = [
  // the first screen
  'Turn your sound on.', 'The professor takes you through the slides.', 'Ask the professor anything, or say "repeat" or "simpler please" at any time.',
  'What should {teacher} call you? (optional)', 'Your first name', 'Start Lesson', 'Continue where you left off', 'Start from the beginning',
  'Slide {n} of {total}', 'Topic {n} of {total}', 'In about {minutes} minutes you’ll learn:', 'Got it, continue',
  // the buttons under the slide
  'Back', 'Pause', 'Resume', 'Next', 'Next slide', 'Repeat', 'Simpler words', 'Show another way', 'Another way', 'Hold to ask',
  'Listening… let go to send', 'Ask a question…', 'Ask a question, or "next"…', 'Send', 'Guide', 'Options', 'Chat', 'Classmates', 'Start over',
  'Ask the professor anything…', 'Part {n} of {total}', 'Slide {n}', 'Type to the class',
  // Options
  'Voice speed', 'Slower', 'Normal', 'Faster', 'Volume', 'Mute', 'Unmute',
  'Interrupt', 'Talk over the professor any time (uses the microphone)',
  'Camera', 'Raise your hand to ask; the professor notices if you look lost or step away. Stays on this device.',
  'Maya, Finn and Leo: they ask questions, and Finn has a go at the hands-on activities',
  'Sounds', 'Little sounds in the hands-on activities', 'Class chat', 'The conversation beside the slide', 'The latest line under the slide (tap it for the whole chat)',
  'Larger text', 'Bigger words in the chat, the buttons and the questions', 'High contrast', 'Stronger colours and outlines, easier to see',
  'Using the keyboard', 'Pause, or carry on', 'Skip ahead a little', 'Go back a little', 'Move between buttons', 'space',
  // checking in, your turn, Finn
  'Another way to see it?', 'Pick up the pace?', 'Yes, show me', 'Yes', 'No thanks', 'Your turn: try it on the slide', 'Skip',
  'Is {name} right?', 'Not quite!', 'He’s right', 'Not sure', 'Or say what you think, and why…', 'Say it instead',
  'Class discussion', 'Your turn: say it, or type it below. There’s no wrong answer.', 'I’m not sure', 'Type what you think…',
  // hands-on boxes
  'Nice!', 'Check', 'Your answer', 'Right!', 'Not quite. Try again!', 'The answer: {answer}', 'Show me', 'Practice', '{n} of {total}',
  'The lesson waits here. Press Next when you want to go on.', 'Making new questions…', 'Practise with new numbers', 'Practise again with new numbers',
  'No new questions this time. Try again in a moment.',
  // the guide (what you can do)
  'In this lesson', 'Before you start', 'Here’s what you can do', 'Back to the lesson', 'What you can do in the lesson', 'Ask the professor anything', 'Hold Ask, say it out loud, then let go. Or type your question in the chat.', 'Hear the part again in simpler words. You can also just say “simpler please”.', 'Lost? This shows the part on a different slide. Or say “I’m lost”. There are no wrong questions.', 'The camera, if it’s on', 'Raise your hand to ask a question. The professor also notices if you look puzzled. Nothing is recorded.', 'Hands-on activities', 'Sort, drag, flip and try things yourself. Stuck? The professor helps.', 'Your classmates Maya, Finn and Leo', 'They ask questions too, and you can ask them: “Maya, why is that?” Finn sometimes gets things wrong: see if you can catch him!', 'Back, Pause and Next', 'Back starts the part again (twice: the part before). Next works once a part has played.', 'Watch and listen', 'The professor goes through the slides. Keep your sound on.', 'Pause any time', 'Pause, and carry on when you’re ready.', 'Hear a part again', 'Back starts the part again. Press it twice for the part before. Next works once a part has played.', 'Sort, drag, flip and try things yourself. Each one shows you what’s right.',
  // the end
  'Back to home', 'Where the lesson’s facts come from: view sources',
  // the start page
  'All presentations', 'Start the lesson', 'Pick a version', 'Adaptive', 'Static', 'Start →',
  'The lesson notices you and answers back.', 'The same slides, narrated start to finish.',
  'Classmates Maya, Finn and Leo', 'Simpler words, another way to see it',
  'The professor reads each slide', 'The same hands-on activities', 'Pause, back and next, like a video',
  'Do you want the camera on?', 'Raise your hand to ask a question, and the professor notices if you look puzzled. Nothing is recorded, and it stays on this device.',
  'No', 'You can always turn it off later, in Options.', 'Turn on the microphone', 'Then you can hold Ask and say your question out loud.',
  'Activate mic', 'Allow it above…', 'That’s fine too: you can type your questions, or turn the mic on later.', 'This lesson isn’t open yet',
  'It may not be published yet. Check the link with your teacher.',
] as const;

export type UiString = (typeof UI_STRINGS)[number];

/** A lesson's copy of the words, in its language (Deck.ui): `from` is which list it was made from (uiStringsKey) */
export type UiText = { language: string; from: string; text: Partial<Record<UiString, string>> };

/** Which list a translation was made from: a changed list is translated again */
export function uiStringsKey(): string {
  let h = 2166136261;
  for (const c of UI_STRINGS.join('\n')) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0).toString(36);
}

/** Is this language English (nothing to translate)? */
export const isEnglish = (language: string | undefined) => !language?.trim() || /^(en|english|en-[a-z]+)$/i.test(language.trim());

/** The words' placeholders ({name}) */
const holes = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');

/** A translation as kept: only known words, each with the same {placeholders} as the English, not too long */
export function cleanUiText(raw: unknown): UiText['text'] {
  const out: UiText['text'] = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const s of UI_STRINGS) {
    const v = (raw as Record<string, unknown>)[s];
    if (typeof v !== 'string' || !v.trim() || v.length > 300) continue;
    if (holes(v) !== holes(s)) continue;   // (a lost or made-up {placeholder}: the English one is shown)
    out[s] = v.trim();
  }
  return out;
}

// The words being shown now: the lesson page and the start page set them for their lesson (setUiText)
let current: UiText['text'] | null = null;
export function setUiText(text: UiText['text'] | null | undefined): void { current = text ?? null; }

/** A word on the page, in the lesson's language; {name}s filled in */
export function t(s: UiString, vars?: Record<string, string | number>): string {
  let out: string = current?.[s] ?? s;
  if (vars) out = out.replace(/\{(\w+)\}/g, (all, k: string) => (k in vars ? String(vars[k]) : all));
  return out;
}
