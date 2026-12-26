import { chat } from './ai';
import { parseNumber, acceptedAnswers } from './answerMatch';
import { tellsAnswer, type HintAsk, type Hints } from './hintLadder';

/*
 * Help with a "Type the answer" question, for the lesson page:
 *   - a HINT after a wrong try: the next step or the likely slip, never the answer itself
 *   - the same question with FRESH NUMBERS, to practise again. The model's sums aren't trusted: it also gives the
 *     sum as plain arithmetic ("3/4 + 1/8"), which is worked out here and has to equal the answer it gave.
 */

/** Plain arithmetic ("(3/4 + 1/8) * 2"), worked out as exact fractions. null: not arithmetic, or a division by zero */
export function evaluate(expr: string): number | null {
  // ("1/5 + 3/5 = 4/5": the sum is what's before the equals sign; "1 1/2" is one and a half, not eleven halves)
  const src = expr.split('=')[0].replace(/(\d+)\s+(\d+)\s*\/\s*(\d+)/g, '($1+$2/$3)').replace(/[×x]/g, '*').replace(/÷/g, '/').replace(/[−–]/g, '-').replace(/\s+/g, '');
  if (!src || /[^0-9+\-*/().]/.test(src)) return null;
  let i = 0;
  type F = [number, number];   // numerator, denominator
  const g = (a: number, b: number): number => (b ? g(b, a % b) : Math.abs(a));
  const norm = ([n, d]: F): F => { const k = g(n, d) || 1; return d < 0 ? [-n / k, -d / k] : [n / k, d / k]; };
  const num = (): F | null => {
    const m = src.slice(i).match(/^\d*\.?\d+/);
    if (!m) return null;
    i += m[0].length;
    const dec = (m[0].split('.')[1] ?? '').length;
    return norm([Math.round(Number(m[0]) * 10 ** dec), 10 ** dec]);
  };
  const atom = (): F | null => {
    if (src[i] === '-') { i++; const v = atom(); return v && [-v[0], v[1]]; }
    if (src[i] === '(') { i++; const v = sum(); if (!v || src[i] !== ')') return null; i++; return v; }
    return num();
  };
  const product = (): F | null => {
    let a = atom();
    while (a && (src[i] === '*' || src[i] === '/')) {
      const op = src[i++];
      const b = atom();
      if (!b || (op === '/' && !b[0])) return null;
      a = norm(op === '*' ? [a[0] * b[0], a[1] * b[1]] : [a[0] * b[1], a[1] * b[0]]);
    }
    return a;
  };
  function sum(): F | null {
    let a = product();
    while (a && (src[i] === '+' || src[i] === '-')) {
      const op = src[i++];
      const b = product();
      if (!b) return null;
      a = norm([a[0] * b[1] + (op === '+' ? 1 : -1) * b[0] * a[1], a[1] * b[1]]);
    }
    return a;
  }
  const v = sum();
  return v && i === src.length && v[1] ? v[0] / v[1] : null;
}

/** One short hint for a wrong answer (never the answer). Empty when the model gave it away. */
export async function hintFor(question: string, key: string, tried: string): Promise<string> {
  const out = (await chat(
    'A learner aged {{ages}} got a practice question wrong. Give ONE short hint, under 25 words, in {{language}}: the next step to take, ' +
      'or the slip they most likely made with their answer. Never say the answer, and never a number or word that IS the answer. ' +
      'Kind and plain, as a good teacher would say it. Plain text only.',
    `QUESTION: ${question}\nTHE RIGHT ANSWER (do not say it): ${key}\nTHEY ANSWERED: ${tried}`,
    false, 200,
  )).trim().replace(/^hint:\s*/i, '');
  const gives = acceptedAnswers(key).some((a) => a.length > 1 && new RegExp(`(^|[^\\w/.])${a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\w/])`, 'i').test(out));
  return gives ? '' : out.slice(0, 240);
}

/** "Remember your guess?" (guess first: lib/canvas/guess.ts): what the learner guessed in their own words, next to what the lesson then said */
export async function recallGuess(question: string, answer: string, guess: string): Promise<string> {
  const out = (await chat(
    'A teacher asked a learner aged {{ages}} for a guess before a part of the lesson. The lesson has now told the answer. Write what the teacher says, in {{language}}: ' +
      'one or two short sentences, under 30 words, starting with "Remember your guess?" (in {{language}}). Say their guess back in a few words, then how it goes with the answer: the same, partly, or a different idea, ' +
      'and what the answer is. Friendly and interested. Never "wrong", "incorrect", a score, or praise for being right. If what they wrote is a joke, rude or not a guess, only say the answer again kindly. Plain text only.',
    `THE QUESTION: ${question}\nTHE ANSWER THE LESSON GAVE: ${answer}\nTHE LEARNER GUESSED: ${guess}`,
    false, 200,
  )).trim();
  return /\b(wrong|incorrect)\b/i.test(out) ? '' : out.slice(0, 300);
}

const ABOUT: Partial<Record<HintAsk['kind'], string>> = {
  sort: 'Put each item in the group it belongs in.', match: 'Find what goes with each item.', order: 'Tap the steps in the right order.',
  cards: 'Guess what is on the back of the card before flipping it.', answer: 'Type the answer to the question.', blank: 'Find the word missing from the sentence.',
};
/** Two hints for one item of a hands-on box (the hint ladder: lib/canvas/hintLadder.ts), neither says the answer. One that does: '' */
export async function hintSteps(ask: HintAsk, slide: string): Promise<Hints> {
  const o = JSON.parse(await chat(
    'A learner aged {{ages}} is stuck on ONE item of a hands-on activity. Write two hints for it, in {{language}}. ' +
      '"small": a nudge, under 18 words: what to notice first, or one small question that gets them thinking about it. ' +
      '"big": a much stronger clue, under 30 words: the key fact or the next step, so only the last bit is left for them. ' +
      'Neither says the answer, or which group, partner, word or step is right. Both are about this item, from the slide or plain facts you are sure of; ' +
      'never make anything up. If they already tried something, help with that slip in "big". ' +
      'Kind and plain, as a good teacher says it out loud. Never "wrong", never only "try again" or "you can do it". Reply as JSON: {"small":"…","big":"…"}',
    [
      `THE ACTIVITY: ${ask.prompt || ABOUT[ask.kind] || ''} (${ABOUT[ask.kind] ?? ''})`,
      ask.kind === 'order' ? `STEPS ALREADY DONE: ${ask.choices.join(' → ') || 'none'}` : `THE ITEM THEY ARE ON: ${ask.item}`,
      ask.kind !== 'order' && ask.choices.length ? `THE CHOICES: ${ask.choices.join(' | ')}` : '',
      `${ask.kind === 'order' ? 'THE STEP THAT COMES NEXT' : 'THE RIGHT ANSWER'} (do not say it): ${ask.correct}`,
      ask.tried.length ? `THEY TRIED: ${ask.tried.join(' | ')}` : 'THEY HAVE NOT TRIED ANYTHING YET',
      slide ? `ON THE SLIDE: ${slide}` : '',
    ].filter(Boolean).join('\n'),
    true, 300,
  ));
  const clean = (v: unknown) => {
    const s = String(v ?? '').trim().slice(0, 240);
    return s && !tellsAnswer(s, ask) ? s : '';
  };
  return { small: clean(o?.small), big: clean(o?.big) };
}

/** The same kind of question with other numbers, checked: null when it isn't a sum, or the model's sum didn't add up */
export async function freshQuestion(question: string, key: string): Promise<{ question: string; answer: string } | null> {
  const first = acceptedAnswers(key)[0] ?? '';
  if (parseNumber(first) === null) return null;   // (only questions with a number for an answer)
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const o = JSON.parse(await chat(
        'You write ONE practice question for a learner aged {{ages}}, in {{language}}: the SAME skill, the same kind of wording and about the same ' +
          'difficulty as the question given, with DIFFERENT numbers (and a different everyday thing if it has one). The answer must come out clean, ' +
          'in the same form as the original answer (a fraction stays a fraction in lowest terms, a whole number stays whole, the same unit if it had one). ' +
          'Reply as JSON: {"question":"…","answer":"…","check":"the sum as plain arithmetic that equals the answer, only digits and + - * / ( ) ."}',
        `QUESTION: ${question}\nITS ANSWER: ${first}`,
        true, 400,
      ));
      const q = String(o?.question ?? '').trim(), a = String(o?.answer ?? '').trim();
      const want = parseNumber(a), got = evaluate(String(o?.check ?? ''));
      if (!q || q === question || want === null || got === null) continue;
      if (Math.abs(want - got) > 1e-6 * Math.max(1, Math.abs(got))) continue;
      return { question: q.slice(0, 300), answer: a.slice(0, 60) };
    } catch { /* try once more */ }
  }
  return null;
}
