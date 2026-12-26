import { NextResponse } from 'next/server';
import { lessonOf } from '@/lib/canvas/lessonProfiles';
import { enterProfile } from '@/lib/canvas/lessonContext';
import { rateLimit } from '@/lib/rateLimit';
import { freshQuestion, hintFor, hintSteps, recallGuess } from '@/lib/canvas/practice';
import { HINT_KINDS, type HintAsk } from '@/lib/canvas/hintLadder';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

// POST { kind: 'hint', question, answer, tried } → { hint }        (a hint after a wrong typed answer)
// POST { kind: 'fresh', question, answer }       → { question, answer } | { none: true }   (the same sum, new numbers)
// POST { kind: 'steps', ask: HintAsk, slide }    → { small, big }   (the hint ladder: a nudge and a bigger hint for one item)
// POST { kind: 'guess', question, answer, tried } → { line }      (guess first: "Remember your guess? …")
// From the lesson page's "Type the answer" boxes (components/canvas/Activity.tsx).
export async function POST(req: Request) {
  const limited = await rateLimit(req, 'practice');
  if (limited) return limited;
  enterProfile(await lessonOf(req));
  const body = await req.json().catch(() => null) ?? {};
  if (body.kind === 'steps') {
    const ask = hintAsk(body.ask);
    if (!ask) return NextResponse.json({ error: 'Bad question' }, { status: 400 });
    try {
      return NextResponse.json(await hintSteps(ask, words(body.slide, 1500)));
    } catch (e) {
      console.error('tutor/practice error:', e instanceof Error ? e.message : e);
      return NextResponse.json({ error: 'That didn’t work this time.' }, { status: 500 });
    }
  }
  const question = typeof body.question === 'string' ? body.question.trim().slice(0, 400) : '';
  const answer = typeof body.answer === 'string' ? body.answer.trim().slice(0, 120) : '';
  if (!question || !answer) return NextResponse.json({ error: 'Bad question' }, { status: 400 });
  try {
    if (body.kind === 'hint') {
      const tried = typeof body.tried === 'string' ? body.tried.trim().slice(0, 120) : '';
      return NextResponse.json({ hint: await hintFor(question, answer, tried) });
    }
    if (body.kind === 'guess') return NextResponse.json({ line: await recallGuess(question, answer, words(body.tried, 80)) });
    if (body.kind === 'fresh') {
      const made = await freshQuestion(question, answer);
      return NextResponse.json(made ?? { none: true });
    }
    return NextResponse.json({ error: 'Bad kind' }, { status: 400 });
  } catch (e) {
    console.error('tutor/practice error:', e instanceof Error ? e.message : e);
    return NextResponse.json({ error: 'That didn’t work this time.' }, { status: 500 });
  }
}

const words = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const list = (v: unknown) => (Array.isArray(v) ? v.map((x) => words(x, 120)).filter(Boolean).slice(0, 12) : []);
/** What the hint is for, as the page sent it: null when it isn't one */
function hintAsk(v: unknown): HintAsk | null {
  const r = (v ?? {}) as Record<string, unknown>;
  const kind = HINT_KINDS.find((k) => k === r.kind);
  const item = words(r.item, 400), correct = words(r.correct, 200);
  return kind && item && correct ? { kind, item, correct, prompt: words(r.prompt, 300), tried: list(r.tried).slice(-4), choices: list(r.choices) } : null;
}
