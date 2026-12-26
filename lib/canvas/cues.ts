import { COMMAND_ACK_TEXT } from '@/lib/deckCommands';

// Short lines the canvas page says itself: command replies ("Skipping ahead.")
// and the camera/voice cues. Recorded once by /api/cues and reused; spoken
// live if they can't be.
export const CUE_TEXT = {
  ...COMMAND_ACK_TEXT,
  cmd_nextClip: 'Skipping that bit.',
  cmd_hearFirst: 'Let’s hear this part first.',
  cue_more: 'Anything else, or shall we go on?',
  cue_handRaise: 'Do you have a question?',
  cue_away: "Take your time. I'll wait.",
  cue_back: 'Alright, picking up where we left off.',
  cue_confused: "You look puzzled. Want me to go over that a different way? Say yes, or tell me exactly what's tripping you up.",
  cue_bored: "You've gone quiet on me. Should I pick up the pace? Say yes, or tell me what's on your mind.",
  cue_listening: "I'm listening.",
  // the answer is taking a moment (WAIT_LINE), and a learner who couldn't be understood (DIDNT_CATCH)
  cue_wait1: 'Hmm, let me think about that.',
  cue_wait2: 'Ooh, give me a second on that one.',
  cue_wait3: 'Let me work out how to say this.',
  cue_waitAnother: 'Okay, let me think of another way to say it.',
  cue_notHeard: "Sorry, I didn't catch that. Could you say it again?",
  cue_notHeard2: "I still didn't catch that, sorry. You could try typing it.",
  cue_intro: "Hey! I'm Professor Marine. Let's dive in.",
  cue_selfCheck: 'How did that section go?',
  cue_conclusionIntro: "Let's take a moment to look back at everything we covered today.",
  cue_conclusionOutro: "And that's the whole story. Thanks for joining me.",
} as const;

export type CueKey = keyof typeof CUE_TEXT;
