import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { editorName } from '@/lib/editorAuth';
import { deleteDeck, isLessonId, readDeck, writeDeck } from '@/lib/canvas/store';
import { writeRecap } from '@/lib/canvas/prepare';
import { cleanName, MAX_NAME, nameTaken, saveVersion } from '@/lib/canvas/saved';
import { forgetLesson } from '@/lib/canvas/lessonProfiles';

export const maxDuration = 120;   // (was 60: the bigger model takes longer per call)

export const dynamic = 'force-dynamic';

// POST { lesson, saveAs } → the saved draft becomes the live deck, and is saved under the name
// `saveAs` (a name not used before: lib/canvas/saved.ts), to load again later.
// DELETE { lesson } → takes the live deck down (the presentation goes back to the AI lesson).
export async function POST(req: Request) {
  const { lesson, baseRev, saveAs } = await req.json().catch(() => null) ?? {};
  if (!isLessonId(lesson)) return NextResponse.json({ error: 'Bad lesson' }, { status: 400 });
  // The name it's saved as: checked before anything goes live
  const name = cleanName(saveAs);
  if (!name) return NextResponse.json({ error: `Give this version a name (up to ${MAX_NAME} characters)`, field: 'saveAs' }, { status: 400 });
  if (await nameTaken(name)) return NextResponse.json({ error: `“${name}” is already used: pick another name`, field: 'saveAs' }, { status: 409 });
  const draft = await readDeck(lesson, 'draft');
  // Someone saved a different draft since this editor's last save: don't
  // publish slides the person pressing Publish hasn't seen
  if (baseRev !== undefined && draft?.editRev && draft.editRev !== baseRev) {
    return NextResponse.json({ error: 'conflict', conflict: { by: draft.updatedBy ?? 'someone', at: draft.updatedAt ?? null } }, { status: 409 });
  }
  if (!draft || draft.slides.length === 0) {
    return NextResponse.json({ error: 'Save at least one slide before publishing' }, { status: 400 });
  }
  const by = await editorName(req);
  // The end-of-lesson recap: written by the AI unless someone wrote their own
  let recapError: string | null = null;
  if (!draft.recap?.trim() || draft.recapByAI) {
    try {
      draft.recap = await writeRecap(draft);
      draft.recapByAI = true;
      await writeDeck(lesson, 'draft', draft, by);
    } catch (e) {
      recapError = `The recap couldn't be written: ${e instanceof Error ? e.message : String(e)}`;
    }
  }
  // The editor's check results stay with the draft: learners get the lesson without them
  // (a hands-on box keeps only whether its answers checked out: Finn plays only those)
  const { checks: _editorOnly, ...live } = structuredClone(draft);
  for (const s of live.slides) for (const e of [...s.elements, ...(s.helper?.elements ?? [])]) {
    if (e.type === 'activity' && e.answerCheck) e.answerCheck = { from: e.answerCheck.from, ok: e.answerCheck.ok };
  }
  live.savedAs = name;   // (the publish history's copy has its name too)
  live.closed = undefined;
  // (published again: back on the site, if it had been taken off)
  if (draft.closed) { draft.closed = undefined; await writeDeck(lesson, 'draft', draft, by); }
  const saveError = await saveVersion(lesson, name, draft, by);
  const warning = (await writeDeck(lesson, 'live', live, by)) ?? recapError ?? (saveError ? `Published, but not saved under that name: ${saveError}` : null);
  forgetLesson(lesson);
  revalidatePath('/');   // (the home page's list)
  return NextResponse.json({ ok: true, publishedAt: new Date().toISOString(), by, warning, savedAs: saveError ? null : name, recap: draft.recap ?? null, recapByAI: !!draft.recapByAI });
}

// DELETE { lesson, off? } → takes the published deck down. off: true also takes the lesson off the site: learners
// can't open it (not even an AI-made version, not by its link) and it leaves the Presentations page, until it's
// published again or opened again (PATCH). The draft stays either way. (The blue catfish lesson can't be taken off.)
export async function DELETE(req: Request) {
  const { lesson, off } = await req.json().catch(() => null) ?? {};
  if (!isLessonId(lesson)) return NextResponse.json({ error: 'Bad lesson' }, { status: 400 });
  if (off === true) {
    if (/^blue-catfish/.test(lesson)) return NextResponse.json({ error: 'Blue Catfish is the main lesson, so it stays on the site' }, { status: 400 });
    const failed = await setClosed(lesson, true, await editorName(req));
    if (failed) return NextResponse.json({ error: failed }, { status: 400 });
  }
  const warning = await deleteDeck(lesson, 'live');
  forgetLesson(lesson);
  revalidatePath('/');   // (the home page's list)
  return NextResponse.json({ ok: true, warning, closed: off === true });
}

// PATCH { lesson } → a lesson taken off the site is opened again (as it is: its AI-made version, if it has one,
// until it's published)
export async function PATCH(req: Request) {
  const { lesson } = await req.json().catch(() => null) ?? {};
  if (!isLessonId(lesson)) return NextResponse.json({ error: 'Bad lesson' }, { status: 400 });
  const failed = await setClosed(lesson, false, await editorName(req));
  if (failed) return NextResponse.json({ error: failed }, { status: 400 });
  forgetLesson(lesson);
  revalidatePath('/');   // (the home page's list)
  return NextResponse.json({ ok: true, closed: false });
}

/** The draft's "taken off the site" mark (the draft holds it: it's what stays when nothing is published) */
async function setClosed(lesson: string, closed: boolean, by: string): Promise<string | null> {
  const draft = await readDeck(lesson, 'draft');
  if (!draft) return 'That lesson has no draft';
  if (!!draft.closed === closed) return null;
  draft.closed = closed || undefined;
  return writeDeck(lesson, 'draft', draft, by);
}
