import type { SelfCheckRating } from '@/lib/learnerState';
import { CLASSMATE_NAME } from '@/lib/voice';
import { t, type UiString } from '@/lib/uiText';
import type { FinnKind } from '@/lib/lesson/types';
import { TEACHER } from '@/lib/lesson/teacher';

/*
 * What the professor and the classmates say, ready-made (no AI).
 */

export const pickOne = <T,>(list: T[]): T => list[Math.floor(Math.random() * list.length)];
export const FINN_ASK: Record<FinnKind, string[]> = {
  caught: ['What makes you say that?', "Ooh, what do you think is actually true?", 'Interesting! What do you think the real answer is?'],
  fooled: ['What makes you think he’s right?', 'Tell me more. Why do you think so?'],
  unsure: ["That's okay! What's your best guess?", 'No problem. Which part are you not sure about?'],
};
// The learner caught Finn AND said what's right: the professor confirms it, without saying it all again (was: the AI was
// told not to repeat them, and still did: "Good catch! Actually, blue catfish are native to the Mississippi, Missouri…")
export const FINN_CAUGHT_RIGHT = (you: string) => t(pickOne([
  "Good catch{you}! That's exactly right.",
  "Good catch{you}! You've got it exactly right.",
  'Spot on{you}! Good catch.',
] as const), { you }) + ' ' + t(pickOne(['Easy mix-up, {mate}!', 'Nice try, {mate}. That one trips people up.', "Don't worry, {mate}, easy one to mix up."] as const), { mate: CLASSMATE_NAME });

// Finn's ready-made lines (the live ones are checked first: lib/canvas … app/api/classmate, explain)
export const EXPLAIN_THANKS = ['Ohh, that makes sense now. Thanks!', 'Oh, I get it now. Thanks!'] as const;
export const EXPLAIN_GOT_IT = ['Ohh, now I get it. Thanks!', 'Oh! Okay, that helps. Thanks!'] as const;
export const MATE_UNSURE = () => t(pickOne(['Hmm, I’m not sure. {teacher}?', 'Good question. I don’t know! {teacher}?'] as const), { teacher: TEACHER.name });
export const ROOM_REACT = ['Ooh, I was thinking something like that too.', 'Hmm, I wasn’t sure about that one either.', 'I was wondering the same thing!'];
export const ROOM_TO_ANSWER = 'Good thinking, everyone. Here’s the answer.';
// After a question, straight to the slide's hands-on box when the learner seems to get it (no instructions again)
export const QUICK_TURN = 'Your turn! Give this one a go.';
export const QUICK_TURN_INVITE = 'Your turn! See if you can do this one.';   // (…_INVITE: with the talking rules, TALK_RULES)
export const CHECK_IN_LINE = "Hmm, that part seems a little tricky. Want me to go over it a different way? Say yes, or tell me what's tripping you up.";
// Short reactions, no AI: the classmates are in the room too
export const FINN_THANKS = ['Oh! Right, thanks!', 'Ohh, I mixed that up. Thanks!', 'Got it. Thanks for catching that!'];
// Finn owning up to a caught mix-up at his next turn (FINN_REMEMBERS), when the AI's line isn't ready or added a fact
export const FINN_OWN_UP = ['Okay, okay, I won’t mix that one up again!', 'Don’t worry, I remember now. No more mix-ups from me!'];
export const FINN_OOPS = ['Oops, my bad!', 'Oh no, I got that one wrong. Sorry!'];
export const SAME_QUESTION = ['Ooh, I was wondering that too!', 'Thanks, that helped me too.', 'Oh, cool. I didn\'t know that!'];
export const SELF_CHECK_SAID: Record<SelfCheckRating, UiString> = { got: 'Got it', kind: 'Kind of', lost: 'Lost me' };
// After "kind of" / "lost me" at the end of a part
export const REPLAY_ASK_KIND = 'No problem. Want to see that part a different way?';
export const REPLAY_ASK_LOST = "That's okay, it happens. Want me to show you that part a different way?";
// After "got it" on a topic the confusion meter says was confusing (lib/confusion.ts): offered anyway, lightly
export const REPLAY_ASK_GOT = 'Great! That part had a few tricky bits, though. Want a quick look at it a different way, just in case?';
export const SMOOTH_LINE = 'Nice, that part went smoothly!';
// A hands-on box finished with an answer given away ("Show me"): no "Nice work!" for it
export const SHOWN_LINE = "Now you've seen how it goes. Let's keep going.";
export const REPLAY_ASK_SKIPPED = 'That part looked a little tricky. Want me to show it to you a different way?';
// Cards, when the instructions don't already ask for a guess (said once per box)
export const THINK_LINE = 'Before you flip one, take a second to guess the answer in your head.';
export const THINK_LINE_INVITE = 'Before you flip one, you could try guessing the answer in your head.';
export const SKIP_LINE = "No problem. Here's how it goes.";

/** What Finn says when he has a go in a hands-on box */
export function finnHandsOnLine(e: { item: string; group?: string; guess?: string }): string {
  return e.guess ? `Ooh, I know this one! I bet it's ${e.guess}!` : `Ooh, let me help! ${e.item} goes in ${e.group}!`;
}
export const goodCatch = (item: string, group: string, name: string) => `Good catch${name ? `, ${name}` : ''}! ${item} goes in ${group}.`;
export const NICE_TRY = `Nice try, ${CLASSMATE_NAME}! Not quite.`;
export const TAKE_ANOTHER_LOOK = `Hmm, almost! Take another look at where ${CLASSMATE_NAME} put his.`;
export const TAKE_ANOTHER_LOOK_INVITE = `Hmm, almost! You could look again at where ${CLASSMATE_NAME} put his.`;

/** The hello with the learner's name: one clip, so there's no gap around the name. */
export const greeting = (name: string) => t("Hey {name}! I'm {teacher}. Let's dive in.", { name, teacher: TEACHER.name });
/**
 * The hello that says what they are (SAYS_ITS_AI): computers, who can be wrong. mates: the classmates are in the lesson;
 * ask: the learner can ask about it (not in the static version, where nobody answers)
 */
export const helloFromAi = (name: string, { mates, ask }: { mates: boolean; ask: boolean }) => [
  name ? t("Hey {name}! I'm {teacher}.", { name, teacher: TEACHER.name }) : t("Hey! I'm {teacher}.", { teacher: TEACHER.name }),
  t("I'm a computer, not a person, so I can be wrong sometimes."),
  ...(ask ? [t('If something sounds off, just ask me.')] : []),
  ...(mates ? [t('Maya, Finn and Leo are computers too.')] : []),
  t("Let's dive in!"),
].join(' ');
export const welcomeBack = (name: string) => (name ? t("Welcome back, {name}! Let's pick up where we left off.", { name }) : t("Welcome back! Let's pick up where we left off."));
