/*
 * The lesson page's timings and thresholds (the switches a person would want to change: lib/settings.ts).
 */

// Follow-ups to a one-click answer on Finn (they say which, not why); then the learner's words lead
export const FINN_FOLLOWUPS = 2;
export const HEADS_UP_MS = 900;         // "Maya has a question": a moment before a classmate speaks
export const MORPH_BACK_MS = 950;   // a morph back finishes before the lesson moves to another slide
export const HAND_RING_MS = 2500;   // how long the camera bubble stays yellow after a raised hand
// Spotlight: while a box is being said, the rest of the slide fades to this (1 = off). Kept light on purpose.
export const SPOTLIGHT = 0.7;
// How often Finn's turn at a topic's end is a mistake for the learner to catch (else a question; 0 = never).
// The classmates take turns there (lib/classmates.ts turnAt): Maya, Finn, Leo, Finn… so Maya shows how asking goes first.
// was: 0.5 (only Finn, never his first turn)
// const FINN_MISTAKE_CHANCE = 1;   // (was: Finn's turns came in a fixed rotation, Maya, Finn, Leo, Finn (turnAt), and were always mix-ups; now classmateTurn and classmateLine decide, components/lesson/hooks/useClassmates.ts)
// The question bank: how close (meaning, 0-1) a learner's question must be to a bank question for its answer
// slide to play, and to count as related (a classmate asks it next); up to BANK_FOLLOW_UPS related ones
export const BANK_ANSWER_MIN = 0.62;
export const BANK_RELATED_MIN = 0.42;
export const BANK_FOLLOW_UPS = 2;
// "Back to the lesson" this soon after the answers began: the slide they asked on picks up where it was
// (they didn't stay for the answers); later, on to what comes next
export const BACK_QUICK_MS = 5000;
/*
 * A classmate's moment in the middle of a topic (classmateMid), after a box's sentence is finished (the player waits there,
 * as for a hands-on box), when something calls for it:
 *   - they struggled on this slide ("simpler please", "I'm lost", "again", hands-on mistakes, a puzzled face): the topic's open
 *     question closest to it
 *   - the slide is about a question nobody has asked: now and then a classmate is curious (more often for a learner who rarely asks)
 * ("Kind of" / "Lost me" about a topic: its leftover question comes at that topic's end, after "another way?": lostQuestion.)
 * At most one a topic, never on its last slide (the topic's end has its own turn), and not soon after the learner asked or a
 * classmate spoke (a helping moment waits less than a curious one). Its question's answer slide plays, then the lesson carries on with the next box.
 */
export const MID_COOLDOWN_MS = 45_000;        // a curious moment
export const MID_HELP_COOLDOWN_MS = 12_000;   // one that helps (struggling here): sooner
// "Another way to see it": watched to the end, or this long before "back to the lesson", counts as using it
export const HELPER_USED_MS = 8000;
export const MID_RELATED_MIN = 0.45;   // how close (meaning, 0-1) the slide and the question must be for a curious moment
// (CLASSMATES_ON_SCREEN) A topic end's bank question this close (0-1) to the slide on the screen, or one written about the slide
export const ON_SCREEN_BANK_MIN = 0.68;
export const MID_CHANCE: Record<number, number> = { 1: 0.3, 2: 0.18, 3: 0.08 };   // per box, by classmateBudget's rhythm (every 1, 2 or 3 topics)
export const MIN_VISUAL_MS = 3000;   // a board (or slide) shown with an answer stays up at least this long
export const EXCHANGE_HIDE_MS = 12000;   // the question + answer box under the slide goes away this long after the answer
export const SKIP_LOOK_MS = 1800;   // after that line, a moment to look at the answers before the lesson goes on
export const FINN_HANDS_ON_DELAY_MS = 900;   // Finn's go in a hands-on box, this long after the learner's turn begins
export const STEP_IN_AFTER = 2;              // the same item wrong this many times: the professor explains it
export const STEP_IN_MAX = 2;                // at most this many explanations per hands-on box
