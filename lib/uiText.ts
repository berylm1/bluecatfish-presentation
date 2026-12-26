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
  'Your teacher and classmates are computers (AI). They can be wrong sometimes.', 'Your teacher is a computer (AI). It can be wrong sometimes.',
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
  'Calm mode', 'Just you and the professor: no classmates, sounds or movement', 'Easier reading', 'More space between letters and lines, on a softer page',
  'Using the keyboard', 'Pause, or carry on', 'Skip ahead a little', 'Go back a little', 'Move between buttons', 'space',
  // checking in, your turn, Finn
  'Another way to see it?', 'Pick up the pace?', 'Yes, show me', 'Yes', 'No thanks', 'Your turn: try it on the slide', 'Skip',
  'Is {name} right?', 'Not quite!', 'He’s right', 'Not sure', 'Or say what you think, and why…', 'Say it instead',
  'Class discussion', '{name} asks', 'You', 'Your turn: say it, or type it below. There’s no wrong answer.', 'I’m not sure', 'Type what you think…',
  // hands-on boxes: the hints (lib/canvas/hintLadder.ts)
  'Hint', 'Bigger hint', 'Explain it', 'Close the hint', 'Thinking of a hint…',
  'Think about what has to happen before the others can.', 'Look at the last step you got. What could only happen right after it?', 'Which one could happen with nothing before it? Start there.',
  'Think back: when did the lesson talk about this?', 'Say your best guess out loud, then flip it to check.', 'Read it once more, slowly. What is it asking for?',
  'Do just the first small step. What do you get?', 'What do you know about this one? Think back to the slides.', 'It isn’t “{wrong}”. What does that leave?', 'Try the choices one at a time. Which one can’t it be?',
  // hands-on boxes
  'Nice!', 'Check', 'Your answer', 'Right!', 'Not quite. Try again!', 'The answer: {answer}', 'Show me', 'Practice', '{n} of {total}',
  'The lesson waits here. Press Next when you want to go on.', 'Making new questions…', 'Practise with new numbers', 'Practise again with new numbers',
  'No new questions this time. Try again in a moment.',
  // the guide (what you can do)
  'In this lesson', 'Before you start', 'Here’s what you can do', 'Back to the lesson', 'What you can do in the lesson', 'Ask the professor anything', 'Hold Ask, say it out loud, then let go. Or type your question in the chat.', 'Hear the part again in simpler words. You can also just say “simpler please”.', 'Lost? This shows the part on a different slide. Or say “I’m lost”. There are no wrong questions.', 'The camera, if it’s on', 'Raise your hand to ask a question. The professor also notices if you look puzzled. Nothing is recorded.', 'Hands-on activities', 'Sort, drag, flip and try things yourself. Stuck? The professor helps.', 'Your classmates Maya, Finn and Leo', 'They ask questions too, and you can ask them: “Maya, why is that?” Finn sometimes gets things wrong: see if you can catch him!', 'Back, Pause and Next', 'Back starts the part again (twice: the part before). Next works once a part has played.', 'Watch and listen', 'The professor goes through the slides. Keep your sound on.', 'Pause any time', 'Pause, and carry on when you’re ready.', 'Hear a part again', 'Back starts the part again. Press it twice for the part before. Next works once a part has played.', 'Sort, drag, flip and try things yourself. Each one shows you what’s right.',
  // the professor couldn't answer
  'Oops, I lost my connection there. Ask me again in a moment.', 'That’s a long one! Could you ask it in a shorter way?', 'Let’s slow down a bit. Ask me again in a moment.',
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
  // what the professor and the classmates say (the cue player translates these as they're said: tr())
  "Hey {name}! I'm {teacher}.", "Hey! I'm {teacher}.", "I'm a computer, not a person, so I can be wrong sometimes.", 'If something sounds off, just ask me.',
  'Maya, Finn and Leo are computers too.', "Let's dive in!",
  'Hmm, let me think about that.', 'Ooh, give me a second on that one.', 'Let me work out how to say this.', 'Okay, let me think of another way to say it.',
  "Sorry, I didn't catch that. Could you say it again?", "I still didn't catch that, sorry. You could try typing it.",
  'Your turn! See if you can do this one.', 'Before you flip one, you could try guessing the answer in your head.', 'Hmm, almost! You could look again at where Finn put his.',
  'Ooh, I was thinking something like that too.', 'Hmm, I wasn’t sure about that one either.', 'I was wondering the same thing!', 'Good thinking, everyone. Here’s the answer.', 'Your turn! Give this one a go.', 'Oh! Right, thanks!', 'Ohh, I mixed that up. Thanks!', 'Got it. Thanks for catching that!', 'Okay, okay, I won’t mix that one up again!', 'Don’t worry, I remember now. No more mix-ups from me!', 'Oops, my bad!', 'Oh no, I got that one wrong. Sorry!', 'Ooh, I was wondering that too!', 'Thanks, that helped me too.', 'Oh, cool. I didn\'t know that!', 'No problem. Want to see that part a different way?', 'That\'s okay, it happens. Want me to show you that part a different way?', 'Great! That part had a few tricky bits, though. Want a quick look at it a different way, just in case?', 'Nice, that part went smoothly!', 'Now you\'ve seen how it goes. Let\'s keep going.', 'That part looked a little tricky. Want me to show it to you a different way?', 'Before you flip one, take a second to guess the answer in your head.', 'No problem. Here\'s how it goes.', 'What makes you say that?', 'Ooh, what do you think is actually true?', 'Interesting! What do you think the real answer is?', 'What makes you think he’s right?', 'Tell me more. Why do you think so?', 'That\'s okay! What\'s your best guess?', 'No problem. Which part are you not sure about?', 'Hey {name}! I\'m {teacher}. Let\'s dive in.', 'Hey! I\'m {teacher}. Let\'s dive in.', 'Welcome back, {name}! Let\'s pick up where we left off.', 'Welcome back! Let\'s pick up where we left off.', 'Nice work, {name}!', 'Nice work!', 'Hmm. {name}, what do you think? Is {mate} right?', 'Hmm. What do you think, is {mate} right?', 'Hmm, I’m not sure. {teacher}?', 'Good question. I don’t know! {teacher}?', 'Good catch{you}! That\'s exactly right.', 'Good catch{you}! You\'ve got it exactly right.', 'Spot on{you}! Good catch.', 'Easy mix-up, {mate}!', 'Nice try, {mate}. That one trips people up.', 'Don\'t worry, {mate}, easy one to mix up.',
  // the end (said, and on the end screen)
  'Great work, {name}!', 'Great work!', 'You covered {parts}.', '{list} and {last}', 'You {things}.',
  'solved a hands-on activity', 'solved {n} hands-on activities', 'got the entire quiz right', 'got {right} of {of} on the quiz',
  'caught {mate}\'s mix-up', 'caught all {n} of {mate}\'s mix-ups', 'caught {n} of {mate}\'s {of} mix-ups', 'asked a great question', 'asked {n} great questions',
  'You stayed locked in for a whole minute.', 'You stayed locked in for a big {n} minutes.',
  'You caught {mate}\'s mix-up.', 'You caught both of {mate}\'s mix-ups.', 'You caught all {n} of {mate}\'s mix-ups.', 'You caught {n} of {mate}\'s {of} mix-ups.',
  'That\'s the lesson, {name}!', 'That\'s the lesson!', 'You finished every part: {parts}', 'You finished the lesson', 'You finished the lesson: {part}',
  'You solved {n} hands-on activity yourself', 'You solved {n} hands-on activities yourself', 'Quiz: {right} of {of} right', 'Quiz: {right} of {of} right. Perfect!',
  'You asked {n} question: curious minds learn more', 'You asked {n} questions: curious minds learn more', 'You stuck with it for {n} minute', 'You stuck with it for {n} minutes',
  '{part} was the trickiest part.', 'Go over it again →', 'Where the lesson’s facts come from: all {n} sources',
  '3 things to tell your family', 'Learn more:', 'Scan to learn more', 'Your badge', 'Badge earned', 'Save the badge',
  'You caught Finn’s mix-up!', 'You caught both of Finn’s mix-ups!', 'You caught all {n} of Finn’s mix-ups!', 'You caught {n} of Finn’s {of} mix-ups!',
  'Finn mixes things up on purpose, and you spotted it.',
  // offers and check-ins on the slide
  'What do you think, {name}?', 'What do you think?', 'Start the lesson over from the first slide?', 'Back to the lesson →', 'Got it, back to the lesson →',
  'How did that section go?', 'How did that go?', 'Got it', 'Kind of', 'Lost me', 'Or just say it (or press 1, 2 or 3).',
  'See that part a different way?', 'No, keep going', 'Or say it: “yes” or “no”', 'Listening', 'Or say it',
  'Tell me more', 'Go ahead: say it or type it', 'Anything else?', 'Ask another', 'Go on', 'View sources',
  '1 line', '{n} lines', '+{n} earlier',
  // The end-of-lesson quiz
  'Quick quiz', 'Skip the quiz', 'Think of your answer first.', 'Show the choices', "Quick quiz! {n} questions, then we're done.", "That's right!", 'Yes, exactly!', 'You got it!', 'Correct!',
  'Not quite. The answer is: {answer}.', 'Not quite. The answer is:', 'That’s right!', 'See how you did →', 'Next question →',
  // A guiding question before the answer
  'Your turn: what do you think?', 'Just tell me',
  // Where am I? (the lesson's map)
  'Where am I?', '{n} of {total} ideas done. Tap one to go back to it.', 'You are here', 'You got this far', 'Done', 'Coming up',
  // Guess first
  'Take a guess', 'Or type your own guess…', 'Skip this', 'Your guess', 'Let’s find out!', 'Interesting! Let’s find out.', 'Remember your guess?',
  'Remember your guess? You said “{guess}”, and that’s just what we found out!', 'Remember your guess? You said “{guess}”. Now you know: {answer}.',
  // Simpler words that stick
  'Simpler words from now on. You can switch it off under Simpler words.', 'Simpler words from now on.', 'The usual words again.', 'Always simpler',
  'Simpler words for the rest of the lesson: on (click to switch off)', 'Simpler words for the rest of the lesson: off (click to switch on)',
  // Explain it to Finn
  "Wait, {name}, I still don't really get “{idea}”. Can you explain it to me?", "Wait, I still don't really get “{idea}”. Can you explain it to me?",
  'Explain it to {name}', 'Explain it in your own words…', 'Ohh, that makes sense now. Thanks!', 'Oh, I get it now. Thanks!',
  'Ohh, now I get it. Thanks!', 'Oh! Okay, that helps. Thanks!',
  'Interrupt on: just start talking and the professor will finish the sentence and listen.',
  'Camera on: raise your hand to ask, and the professor notices if you look lost or step away. Nothing leaves your device.',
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

/** Any line as said or shown: its translation when it's one of the list's (a spoken line, as the cue player gets it), else as it is */
export function tr(text: string): string {
  return (current as Record<string, string> | null)?.[text] ?? text;
}

/** A word on the page, in the lesson's language; {name}s filled in */
export function t(s: UiString, vars?: Record<string, string | number>): string {
  let out: string = current?.[s] ?? s;
  if (vars) out = out.replace(/\{(\w+)\}/g, (all, k: string) => (k in vars ? String(vars[k]) : all));
  return out;
}
