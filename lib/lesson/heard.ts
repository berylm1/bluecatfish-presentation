import type { ClassmateId } from '@/lib/classmates';

/*
 * Understanding what the learner said: yes and no, "I'm lost", talking to a classmate, their call on Finn's mix-up.
 */

// "You lost me" and friends: the learner is confused, not just asking for simpler words
export const CONFUSED = /\blost me\b|\bi'?m lost\b|\b(?:don'?t|do not|didn'?t) (?:understand|get it|get that|get this|follow)\b|\bconfus|\bwhat does (?:that|this|it) (?:even )?mean\b|^huh\b/i;
/**
 * The learner's call on Finn's deliberate mistake: caught it, agreed with it
 * (fooled), not sure, or something else (said in their own words: the
 * professor decides). The buttons say "Not quite, Finn is wrong.",
 * "Yes, Finn is right." and "I'm not sure.".
 */
export function finnVerdictKind(verdict: string): 'caught' | 'fooled' | 'unsure' | 'other' {
  const t = verdict.toLowerCase().trim();
  if (!t || /\b(?:not sure|unsure|don'?t know|no idea|dunno|maybe|i guess|not certain)\b/.test(t)) return 'unsure';
  if (/\b(?:wrong|not (?:quite|right|true|correct)|isn'?t (?:right|true|correct)|incorrect|false|mistake|nope|nah)\b|^no\b/.test(t)) return 'caught';
  if (/\b(?:right|yes|yeah|yep|true|correct|agree)\b/.test(t)) return 'fooled';
  return 'other';
}
/** "Just tell me": no guiding question, the answer */
export const JUST_TELL = /\b(just tell me|tell me the answer|what'?s the answer|just say it|dime la respuesta)\b/i;

export const YES = /^(?:yes|yeah|yep|yup|sure|ok(?:ay)?|please|uh[- ]huh|definitely|go ahead|do it|mhm)\b/i;
export const NO = /^(?:no|nope|nah|not really|i'?m (?:good|fine|ok(?:ay)?)|all good|keep going|carry on)\b/i;
export const GO_ON = /^(?:no|nope|nah|no thanks?|ok(?:ay)?|go on|let'?s go on|carry on|continue|keep going|move on|next|that'?s (?:all|it)|nothing(?: else)?|i'?m (?:good|fine|ok(?:ay)?)|all good)\b/i;
/** "Maya, why is that?" / "what do you think, Leo?": the classmate the learner is talking to, and what they said to them */
export function addressed(text: string): { who: ClassmateId; text: string } | null {
  const t = text.trim();
  // (the name, then a comma or a question word: "Finn is wrong because…" is about Finn, not said to him)
  const front = t.match(/^(?:(?:hey|hi|ok|okay|so|um|and)[\s,]+)?(maya|finn|leo)\b(?:[,:!?]+\s*|\s+(?=(?:what|why|how|when|where|who|can|could|do|does|did|is it|are|tell|explain|help|please)\b))(.*)$/i);
  if (front) return { who: front[1].toLowerCase() as ClassmateId, text: front[2].trim().length > 3 ? front[2].trim() : t };
  const back = t.match(/^(.{4,}?)[,\s]+(maya|finn|leo)[?.!]*$/i);
  return back ? { who: back[2].toLowerCase() as ClassmateId, text: back[1].trim() } : null;
}
// "Where am I?" / "show me the map": the lesson's map (the whole of what they said, so a question about a map on a slide isn't it)
export const MAP_WANTED = /^\W*(?:(?:um+|uh+|ok(?:ay)?|hey|so|wait)\W+)*(?:where (?:am i|are we)(?: now| in the lesson)?|(?:please |can you |can i )*(?:show|open|see|give)(?: me| us)?(?: the| a| my)?(?: lesson)? map|(?:the )?(?:lesson )?map)(?:\W+please)?\W*$/i;
// While a guess is waited for: a question of their own ("What is a shogun?"), not a guess said as one ("the shogun?", "is it the
// farmers?", "what about rice?")
export const ASKS_BACK = /^\W*(?:(?:um+|uh+|ok(?:ay)?|so|wait|but|sorry)\W+)*(?:(?:what|how)(?! about\b)|why|when|where|who|can (?:you|i)|could (?:you|i)|what's|who's)\b.*\s\S.*\?\W*$/i;
// In a hands-on box: they want a hint, not an answer to a question
export const HINT_WANTED = /\b(hint|clue)s?\b|^\s*(please )?(can you )?help( me)?( please)?\s*[.!?]*\s*$|\bi'?m stuck\b/i;
