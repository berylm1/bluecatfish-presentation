import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Deck } from '@/lib/canvas/types';

// Who can open which lesson (lib/canvas/lessonProfiles.ts), with the stored lessons faked
const decks: Record<string, Partial<Record<'draft' | 'live' | 'ai', Deck>>> = {};
const reads: string[] = [];
vi.mock('@/lib/canvas/store', () => ({
  isLessonId: (v: unknown) => typeof v === 'string' && /^[a-z0-9][a-z0-9-]{0,60}$/.test(v),
  listLessons: async () => Object.keys(decks).map((id) => ({ id, title: id })),
  readDeck: async (lesson: string, kind: 'draft' | 'live' | 'ai') => { reads.push(`${lesson}:${kind}`); return decks[lesson]?.[kind] ?? null; },
}));
let editor = false;
vi.mock('@/lib/rateLimit', () => ({ editorOf: async () => (editor ? 'Kai' : null) }));

const deck = (lessonId: string, teacher: string): Deck => ({ lessonId, title: lessonId, source: 'hand', slides: [{ id: 's1', elements: [] }], profile: { title: lessonId, teacher: { name: teacher, signOff: '' } } });
const req = (lesson?: string) => new Request('https://x.test/api', { headers: lesson ? { 'x-lesson': lesson } : {} });

describe('lessonOf / publicProfile', () => {
  beforeEach(() => { vi.resetModules(); editor = false; reads.length = 0;
    for (const k of Object.keys(decks)) delete decks[k];
    decks['published-one'] = { live: deck('published-one', 'Ms. Rivera') };
    decks['draft-only'] = { draft: deck('draft-only', 'Mr. Secret') };
    decks['ai-only'] = { ai: deck('ai-only', 'Sensei Marine') };
    decks['taken-off'] = { ai: deck('taken-off', 'Dr. Gone'), draft: { ...deck('taken-off', 'Dr. Gone'), closed: true } };
    decks['blue-catfish'] = { live: deck('blue-catfish', 'Professor Marine'), draft: { ...deck('blue-catfish', 'Professor Marine'), closed: true } };
  });
  const load = () => import('@/lib/canvas/lessonProfiles');
  it('no header: Blue Catfish', async () => expect((await (await load()).lessonOf(req())).teacher.name).toBe('Professor Marine'));
  it('a published lesson: its own teacher', async () => expect((await (await load()).lessonOf(req('published-one'))).teacher.name).toBe('Ms. Rivera'));
  it('an AI-made one nobody published is open by its link', async () => expect((await (await load()).publicProfile('ai-only'))?.teacher.name).toBe('Sensei Marine'));
  it("a draft nobody published is the editors' only", async () => {
    const m = await load();
    expect(await m.publicProfile('draft-only')).toBeNull();
    expect((await m.lessonOf(req('draft-only'))).teacher.name).toBe('Professor Marine');
    editor = true;
    expect((await m.lessonOf(req('draft-only'))).teacher.name).toBe('Mr. Secret');
  });
  it('a made-up lesson is never looked up', async () => {
    const m = await load();
    expect(await m.publicProfile('no-such-lesson')).toBeNull();
    expect((await m.lessonOf(req('no-such-lesson'))).teacher.name).toBe('Professor Marine');
    expect(reads.filter((r) => r.startsWith('no-such-lesson'))).toEqual([]);
  });
  it('a header that is not a lesson id is Blue Catfish', async () => expect((await (await load()).lessonOf(req('../../etc'))).teacher.name).toBe('Professor Marine'));
  it('a lesson taken off the site is nobody\'s but its editors\'', async () => {
    const m = await load();
    expect(await m.publicProfile('taken-off')).toBeNull();
    expect((await m.lessonOf(req('taken-off'))).teacher.name).toBe('Professor Marine');
    editor = true;
    expect((await m.lessonOf(req('taken-off'))).teacher.name).toBe('Dr. Gone');
  });
  it('Blue Catfish is always open, whatever is stored', async () => expect((await (await load()).publicProfile('blue-catfish'))?.teacher.name).toBe('Professor Marine'));
});
