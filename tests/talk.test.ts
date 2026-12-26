import { afterEach, describe, expect, it } from 'vitest';
import { BLUE_CATFISH, fillPlaceholders, profileOf, sanitizeProfile } from '@/lib/canvas/profile';
import { STYLE } from '@/lib/canvas/ai';
import { CUE_TEXT } from '@/lib/canvas/cues';
import { helloFromAi, QUICK_TURN_INVITE, TAKE_ANOTHER_LOOK_INVITE, THINK_LINE_INVITE } from '@/lib/lesson/lines';
import { setTeacher } from '@/lib/lesson/teacher';
import { setUiText, UI_STRINGS } from '@/lib/uiText';
import { givesItselfAway, onlyRepeats } from '@/lib/canvas/wordChecks';

afterEach(() => setUiText(null));

describe('how the AI talks (lib/lesson/talkRules.ts)', () => {
  const all = '{{inviteRule}}{{talkRules}}{{mateRules}}{{aiRule}}';
  it("Blue Catfish and the study's lesson: instructions exactly as they were", () => {
    expect(fillPlaceholders(all, BLUE_CATFISH)).toBe('');
    expect(fillPlaceholders(all, profileOf({ lessonId: 'blue-catfish' }))).toBe('');
    expect(fillPlaceholders(all, profileOf({ lessonId: 'blue-catfish-study' }))).toBe('');
    expect(fillPlaceholders(STYLE, BLUE_CATFISH)).toMatch(/Facts must be exactly right\.$/);
  });
  it('any other lesson has them, each switched off on its own', () => {
    const on = fillPlaceholders(all, profileOf({ lessonId: 'japan-through-time' }));
    expect(on).toContain('you could try');
    expect(on).toContain('never a close friend');
    expect(on).toContain('You are an AI');
    expect(on).not.toContain('{{');
    const off = profileOf({ lessonId: 'x', profile: { betterTalk: false } });
    expect(fillPlaceholders('{{inviteRule}}{{talkRules}}{{mateRules}}', off)).toBe('');
    expect(fillPlaceholders('{{aiRule}}', off)).toContain('You are an AI');
    expect(fillPlaceholders('{{aiRule}}', profileOf({ lessonId: 'x', profile: { saysAi: false } }))).toBe('');
  });
  it('the switches are kept when a lesson is saved', () => {
    expect(sanitizeProfile({ saysAi: false, betterTalk: true, quizRecall: false })).toMatchObject({ saysAi: false, betterTalk: true, quizRecall: false });
    expect(sanitizeProfile({ saysAi: 'yes' })?.saysAi).toBeUndefined();
  });
});

describe('the hello that says what they are', () => {
  it('with and without a name, the classmates, or anyone to ask', () => {
    setTeacher({ name: 'Ms. Rivera', signOff: '' });
    expect(helloFromAi('Sam', { mates: true, ask: true })).toBe("Hey Sam! I'm Ms. Rivera. I'm a computer, not a person, so I can be wrong sometimes. If something sounds off, just ask me. Maya, Finn and Leo are computers too. Let's dive in!");
    expect(helloFromAi('', { mates: false, ask: false })).toBe("Hey! I'm Ms. Rivera. I'm a computer, not a person, so I can be wrong sometimes. Let's dive in!");
  });
  it('every new line can be translated (it is in the list)', () => {
    const list = new Set<string>(UI_STRINGS);
    for (const s of [CUE_TEXT.cue_wait1, CUE_TEXT.cue_wait2, CUE_TEXT.cue_wait3, CUE_TEXT.cue_waitAnother, CUE_TEXT.cue_notHeard, CUE_TEXT.cue_notHeard2,
      QUICK_TURN_INVITE, THINK_LINE_INVITE, TAKE_ANOTHER_LOOK_INVITE]) expect(list.has(s), s).toBe(true);
  });
});

describe('answers that only say the question again', () => {
  it('caught', () => {
    expect(onlyRepeats('Why do catfish have whiskers?', 'Catfish have whiskers because they are whiskered catfish.')).toBe(true);
    expect(onlyRepeats('Why did the samurai fight?', 'The samurai fought because they would fight.')).toBe(false);   // (an odd verb form: let through, never a wrong alarm)
    expect(onlyRepeats('Why does ice float?', 'Ice floats because it is floating ice.')).toBe(true);
  });
  it('a real answer is fine, however short', () => {
    expect(onlyRepeats('Why do catfish have whiskers?', 'Their whiskers taste and feel food in muddy water.')).toBe(false);
    expect(onlyRepeats('What do catfish eat?', 'They eat crabs.')).toBe(false);
    expect(onlyRepeats('Do catfish eat crabs?', 'Yes, catfish eat crabs.')).toBe(false);
    expect(onlyRepeats('What is 3/4 plus 1/4?', '3/4 plus 1/4 is 1.')).toBe(false);
    expect(onlyRepeats('Why does ice float?', '')).toBe(false);
  });
});

describe('a quiz question that gives itself away', () => {
  it('the right choice much longer than the rest', () => {
    expect(givesItselfAway({ answer: 1, choices: ['Rocks', 'Small fish, crabs and plants from the river bottom', 'Sand', 'Birds'] })).toBe(true);
  });
  it('choices of about the same length, or a longer wrong one', () => {
    expect(givesItselfAway({ answer: 0, choices: ['Crabs and fish', 'Rocks and sand', 'Birds', 'Trees'] })).toBe(false);
    expect(givesItselfAway({ answer: 0, choices: ['Because the water there is warm', 'Because the water there is very cold', 'By boat', 'By plane'] })).toBe(false);
  });
});
