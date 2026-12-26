/*
 * The lesson's settings, in one place: the on/off switches and the timings worth tuning.
 * Change a value here and redeploy. (The code that uses each one imports it from here.)
 * (Elsewhere, the same way: the rate limits are in lib/rateLimits.ts, the AI models in lib/canvas/ai.ts.)
 *
 * A switch that's off is a feature kept but hidden: switch it back on to bring it back.
 * Changing anything marked [study] while a study is collecting data changes what participants get:
 * do it before or after data collection, or apply it to both groups the same way.
 */

/* ------------------------------------------------------------------ the lesson's buttons and screen */
// (after the first participants said "so many buttons": hidden, not removed)
export const SHOW_SOURCES_UNDER_LESSON = false;   // "View sources" under the slide
export const SHOW_OPTION_ICONS = false;           // the little icons beside Options (what's switched on)
export const SHOW_NEXT_SLIDE = false;             // ⏩ Next slide (⏭ Next part moves through the lesson)
export const SHOW_REPEAT = false;                 // ⟲ Repeat (⏮ Back starts the part again)
export const BACK_AGAIN_S = 2.5;                  // ⏮ this early in a part: the part before (later: this part from its start), like a music player
// The top-right transcript: off, the class chat has everything that's said, as a conversation
export const SHOW_FLOATING_TRANSCRIPT = false;
// The question + answer box under the slide: off, the class chat shows them (it made the page taller than the screen)
export const ANSWER_BOX_UNDER_SLIDE = false;
// The class chat's "… is thinking" bubble shows only for a wait longer than this
export const THINKING_AFTER_MS = 500;

/* ------------------------------------------------------------------ the professor */
// The slide itself turns into the helper ("another way to see it") and the plain-words version ("simpler please").
// false: the old popup, and no focus
export const MORPH_HELPERS = true;
// After a "Show another way" slide is heard to its end: on to the next slide (false: back to the slide it came from)
export const HELPER_THEN_NEXT = true;
// [study] Answers to the learner's questions: 1-2 sentences, with "Tell me more" for the full answer (false: the full answer at once)
export const SHORT_ANSWERS = true;
// After the learner's own question is answered: back to where the lesson stopped (false: on to the slide's end)
export const RESUME_AFTER_ANSWER = true;
export const MORE_WAIT_MS = 6000;             // "Anything else, or shall we go on?": this long with no answer = go on
export const MORE_WAIT_WITH_MORE_MS = 10000;  // (the same, with "Tell me more" to pick: a little longer)
export const HOLD_MIN_MS = 700;               // the Ask button: held shorter than this is a tap, and what was heard isn't sent
// [study] Confused overall (the confusion meter): a little longer between slides
export const CONFUSED_PAUSE_MS = 1200;
// [study] A part gets confusing without "I'm lost": the professor checks in, at most this often
// (false: only the camera's puzzled look checks in)
export const METER_CHECK_IN = true;
export const CHECK_IN_EVERY_MS = 60_000;

/* ------------------------------------------------------------------ between topics, and the end */
// "How did that section go?" between topics (Got it / Kind of / Lost me). Off: 28 of the first participants'
// 29 answers were "Got it", from people who then missed the quiz too
export const SELF_CHECK = false;
// (with it on) After "Got it" on a topic the meter says was confusing: "another way?" is offered anyway, lightly
export const OFFER_AFTER_GOT = true;
// (outside the study) Only ask "How did that section go?" when the meter isn't sure (false: always asked)
export const ADAPTIVE_SECTION_CHECK = true;
// The end screen's "trickiest part": from the confusion meter (false: from the old counts)
export const HARDEST_FROM_METER = true;
// The recap's text on the end screen: off, the achievements are there instead (the professor says the recap)
export const SHOW_RECAP_ON_END = false;
// The lesson on its own (not the study): its short quiz at the end, with an obvious "Skip the quiz" (then the end screen,
// with the badge and "3 things to tell your family"). A lesson can switch its own off (the editor: End-of-lesson quiz).
// Not in Blue Catfish (it stays as it was). false: straight to the end screen
export const SHOW_END_QUIZ = true;
// The spoken ending: false = the quick one (what they covered, their achievements, "Marine out!"); true = the old long recap
export const SPOKEN_FULL_RECAP = false;

/* ------------------------------------------------------------------ the classmates (Maya, Finn, Leo) */
// [study] Each classmate line is written live (how they say a reviewed question, their reply when the learner talks
// to them by name), and checked on the server. false: all as written
export const LIVE_CLASSMATES = true;
export const LIVE_WORDS_WAIT_MS = 2500;   // a rewording not ready by then: the question as written
export const SAID_FRESH_MS = 120_000;     // what the learner said this recently can be tied into a classmate's question
// [study] Follow-up questions from classmates after the learner's question: at most this many, and none for this long
// after an answer (a learner asking a few in a row gets just the professor)
export const FOLLOW_UPS_MAX = 1;
export const FOLLOW_UP_COOLDOWN_MS = 45_000;
// [study] After the learner's question is answered (no follow-ups): how often a classmate reacts ("I wondered that too!")
export const REACT_CHANCE = 0.4;
// [study] A topic end that doesn't call for a classmate: how often one is curious anyway
export const CURIOUS_CHANCE = 0.25;
// [study] Confused overall: curious moments this much as often
export const CONFUSED_CURIOUS = 0.5;
// [study] The discussion room: now and then, at a topic's end, the classmate's question goes to the learner first
export const DISCUSSION = true;
export const DISCUSS_MAX = 2;             // per lesson (each adds about a minute)
export const ROOM_WAIT_MS = 45_000;       // the learner says nothing for this long: the discussion goes on without their answer
// The lesson on its own (not the study, which stays as it is until a clean break): the classmates speak about what's on
// the screen and what the learner is asking.
//   - after the learner's question, only follow-ups on the same thing (closer than before, and on the slide's topic)
//   - nothing unprompted in the middle of a topic for a while after the learner asks
//   - a mid-topic question goes with the slide's last box and its picture; a question written for a slide (its
//     anchor, from the bank's newer instructions) is asked while that slide is up
// false: as before
export const CLASSMATES_ON_SCREEN = true;
// (closeness, 0-1: any two blue catfish questions score about 0.5-0.65, so these are high on purpose. Seen live at 0.55:
// "How big do blue catfish get?" got Maya's "How many eggs might a 10-pound female lay?" (0.65) as a follow-up)
export const FOLLOW_UP_SAME_MIN = 0.7;      // (on) how close a follow-up must be to the learner's question (was 0.42)
export const MID_AFTER_ASK_MS = 90_000;     // (on) no mid-topic classmate moment for this long after the learner asks
export const MID_ON_SCREEN_MIN = 0.65;      // (on) how close a mid-topic question must be to the box and picture (was 0.45, the slide)
// Two soft notes before a classmate speaks (off: it was heard as an odd noise at the topics' ends)
export const HEADS_UP_SOUND = false;

/* ------------------------------------------------------------------ Finn's mix-ups */
// [study] At most every 3rd classmate turn (from the 2nd on), and only when the topic went well;
// clear overall (a topic or more in): as often as every 2nd turn
export const MIX_UP_EVERY = 3;
export const MIX_UP_EVERY_CLEAR = 2;
export const FINN_WAIT_MS = 30_000;       // no answer for this long: the professor explains it (as "not sure") and goes on
// [study] Finn remembers the mix-ups the learner caught, and owns up to one later ("I won't mix up ___ again!"),
// at most once a lesson. false: he never brings them up
export const FINN_REMEMBERS = true;
// Explain it to Finn: at the end of a topic, Finn asks the learner to explain one of its ideas to him (Deck.concepts).
// The AI checks what they say against the idea: Finn says what clicked, or asks once about the missing piece, and the
// professor fills in what's still missing. Never in the static version or the study, and only with the classmates on.
// false: never, in any lesson. A lesson can switch it off on its own (the editor's Lesson panel: explainToFinn; off
// for Blue Catfish unless switched on there).
export const EXPLAIN_TO_FINN = true;
export const EXPLAIN_MAX = 2;             // at most this many times a lesson (from its 2nd topic, every other topic at most)
export const EXPLAIN_WAIT_MS = 90_000;    // no answer for this long: as "not sure" (the professor explains it)
// Simpler words that stick: after a learner asks for simpler words this many times, the rest of the lesson is said in
// its simpler words (each part's plain version) and the professor answers simply too. A small "Always simpler" switch
// under Simpler words turns it off (and on again). Not in Blue Catfish. false: never (each "simpler please" is for that part only, as before)
export const SIMPLER_STICKS = true;
export const SIMPLER_STICKS_AFTER = 2;
// Ask in your own language: a learner who asks in another language than the lesson's (a whole sentence) gets the
// professor's answer in that language; the lesson stays in its own. A lesson can switch it off (Lesson panel). false: never
export const ASK_IN_OWN_LANGUAGE = true;
// A guiding question before the answer: when a learner asks something they could work out from what the lesson has
// taught (a "why" or "how"; the AI decides), the professor first asks one small question to get them thinking, waits
// for them, then answers, building on what they said. "Just tell me" (a button) always gets the answer. Never in the
// static version or the study, nor for a learner who's struggling or in the middle of a hands-on box. A lesson can
// switch it off (Lesson panel). false: never
export const GUIDING_QUESTIONS = true;
export const GUIDE_MAX = 3;               // at most this many times a lesson
export const GUIDE_GAP_MS = 120_000;      // and this long apart
export const GUIDE_WAIT_MS = 45_000;      // the learner says nothing for this long: the professor answers
// A worked example after a hands-on box a learner was really stuck on (not one wrong move: wrong on 2 or more of its
// items with 3 or more mistakes, or one item wrong 3 times): once it's done, the professor walks through the item they
// got wrong most, step by step, on a board drawn for it. Once a box, WORKED_MAX a lesson. Never in the static version
// or the study. A lesson can switch it off (Lesson panel). false: never (the box just moves on, as before)
export const WORKED_EXAMPLES = true;
export const WORKED_MAX = 2;

/* From the research papers (branch Research-improve). Each is off for Blue Catfish (the study's lesson stays as it was)
 * and never in the study; a lesson can switch them on or off (Lesson panel). false here: never, in any lesson */
// The teacher says at the start that they (and the classmates) are computers and can be wrong; asked, they say so too
export const SAYS_ITS_AI = true;
// How the AI talks: the teacher invites ("you could try") instead of ordering, points or asks when a learner is stuck
// (never only cheers), uses a few of the learner's own words, and never answers by only saying the question again; the
// classmates never act like a close friend (lib/lesson/talkRules.ts)
export const TALK_RULES = true;
// A short line ("Hmm, let me think about that.") when an answer takes longer than this to come: was silence
export const WAIT_LINE = true;
export const WAIT_LINE_AFTER_MS = 2000;
// "Sorry, I didn't catch that": when a learner spoke and it couldn't be made out. Was: the lesson just carried on
export const DIDNT_CATCH = true;
export const DIDNT_CATCH_WAIT_MS = 6000;  // then the lesson waits this long for them to try again
// The end quiz shows the question first; the choices come with "Show the choices" (remembering it first helps it stick)
export const QUIZ_RECALL = true;
// Two more switches for learners in Options (every lesson but Blue Catfish; off until a learner switches one on, then
// remembered on their browser). false: not in the menu
// Calm mode: no classmates, sounds or check-ins, and nothing on the screen moves unless they move it
export const CALM_MODE = true;
// Easier reading: more space between letters, words and lines, and a soft cream slide instead of a bright one
export const EASIER_READING = true;

// The hint ladder: stuck on an item of a hands-on activity, a learner gets a small hint, then a bigger one, then the
// professor explains it. The wrong moves climb it, and a "Hint" button (or saying "hint"). Never in the static version.
// false: as before (no hints in most activities; the second wrong move on an item, and the professor explains it)
export const HINT_LADDER = true;

// Guess first: before a topic, now and then, the professor asks for a guess at something it's about to teach ("What do you
// think blue catfish eat?"); once that has been said: "Remember your guess?". No score. The AI writes one question a topic
// when the lesson is saved (the editor, "Intro & questions": change it, or switch it off for a topic). Never two topics in a
// row, nor right after the learner answered something else, nor in the static version. false: never
export const GUESS_FIRST = true;
export const GUESS_MAX = 3;               // at most this many times a lesson
export const GUESS_WAIT_MS = 30_000;      // no guess for this long: the lesson goes on
export const GUESS_GAP_MS = 45_000;       // not this soon after the learner answered, or asked, something

// Laser tracing: on a drawing the lesson makes itself (a timeline, a graph, steps, a clock…) the laser follows the words: along
// the line to the part being named, or round it. On a picture it follows a line drawn in the editor (Laser: "Draw a line").
// Not in the static version. Calm mode: the line is marked at once, nothing moves. false: a dot on one spot, as before
export const LASER_TRACING = true;

// "Where am I?": a map of the lesson's topics and ideas (above the slide, or "where am I?" said or typed): done ones ticked, the
// one being taught lit up, a tap to go back to one. The ideas come from the idea map; a lesson without one shows its slides'
// titles. Not in the static version. false: no map
export const LESSON_MAP = true;

/* ------------------------------------------------------------------ the study's pages */
// The study is open: the home page's Start goes to it (consent, quizzes, survey), and /study and /study2 run.
// false (after data collection): Start offers the lesson as adaptive or static, nothing is saved to the study, and
// the study pages say it's closed (?test=1 still runs them, for a look)
export const STUDY_OPEN = false;
// Static vs adaptive: the camera check only for the adaptive group, right after the group is picked (the static
// lesson has no camera). false: everyone does it in the setup checks, before the group is known
export const CAMERA_CHECK_AFTER_GROUP = true;
// The last screen's family card: a QR code to the Maryland DNR page (off: the link only)
export const SHOW_QR = false;
// "Learn more: <one link>" on the family card at the end. Off: a lesson has several sources, and one of them singled
// out didn't feel right; the end screen's link to all of them (the sources page) is there instead
export const SHOW_LEARN_MORE = false;

/* ------------------------------------------------------------------ the editor */
// Learner stats, "What learners asked": a question shows once this many DIFFERENT learners asked it on a slide
// (in their own words: the AI groups same-meaning ones; lib/canvas/askedQuestions.ts)
export const QUESTION_GROUP_MIN = 3;

/* ------------------------------------------------------------------ the season */
// Christmas: light snow and presents in the bottom corners (components/Christmas.tsx), on the home page, a lesson's
// start page and the editor's password page. Never in a lesson, the editor or the study. false: all of it gone
export const CHRISTMAS = true;
