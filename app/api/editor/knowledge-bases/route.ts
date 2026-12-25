import { NextResponse } from 'next/server';
import { lazySupabaseAdmin } from '@/lib/supabase/admin';
import { editorName } from '@/lib/editorAuth';
import { isKbId } from '@/lib/canvas/profile';

export const dynamic = 'force-dynamic';
const supabase = lazySupabaseAdmin();

// The knowledge bases (supabase/migrations/024_knowledge_bases.sql): each a named collection of source chunks and
// pictures that lessons search. GET → the list (with how many chunks and pictures each has); ?inside=<id> → what's in that one. POST { id, title } → a new one.
const DEFAULTS = [{ id: 'blue-catfish', title: 'Blue Catfish' }, { id: 'shared', title: 'Shared by every lesson (pictures)' }];

/** What's in one: its documents (a name, how many pieces, when) and its newest pictures */
async function inside(kb: string) {
  const files = new Map<string, { name: string; pieces: number; at: string }>();
  // (a page at a time: Supabase sends 1000 rows at most)
  for (let from = 0; from < 20000; from += 1000) {
    const { data, error } = await supabase.from('documents3').select('id, source, created_at').eq('kb', kb).order('id').range(from, from + 999);
    if (error) throw error;
    for (const r of (data ?? []) as { source: string | null; created_at: string }[]) {
      const name = r.source || 'Added without a name', f = files.get(name);
      if (f) { f.pieces++; if (r.created_at > f.at) f.at = r.created_at; } else files.set(name, { name, pieces: 1, at: r.created_at });
    }
    if ((data ?? []).length < 1000) break;
  }
  const { data: pictures } = await supabase.from('images2').select('url, description').eq('kb', kb).order('id', { ascending: false }).limit(12);
  return { files: [...files.values()].sort((a, b) => b.at.localeCompare(a.at)), pictures: pictures ?? [] };
}

export async function GET(req: Request) {
  const kb = new URL(req.url).searchParams.get('inside');
  if (kb) {
    if (!isKbId(kb)) return NextResponse.json({ error: 'No such knowledge base' }, { status: 400 });
    try { return NextResponse.json(await inside(kb)); }
    catch (e) { console.error('knowledge base:', e); return NextResponse.json({ error: 'Couldn’t read what’s in it' }, { status: 500 }); }
  }
  const { data, error } = await supabase.from('knowledge_bases').select('id, title').order('created_at');
  if (error) return NextResponse.json({ bases: DEFAULTS, migrated: false });
  const count = async (table: string, kb: string) => (await supabase.from(table).select('id', { count: 'exact', head: true }).eq('kb', kb)).count ?? 0;
  const bases = await Promise.all((data ?? []).map(async (b) => ({ ...b, chunks: await count('documents3', b.id), pictures: await count('images2', b.id) })));
  return NextResponse.json({ bases, migrated: true });
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null) ?? {};
  const title = typeof body.title === 'string' ? body.title.trim().slice(0, 100) : '';
  const id = typeof body.id === 'string' && isKbId(body.id) ? body.id
    : title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);
  if (!title || !id || !isKbId(id)) return NextResponse.json({ error: 'Give the knowledge base a name' }, { status: 400 });
  const { error } = await supabase.from('knowledge_bases').upsert({ id, title, created_by: await editorName(req) }, { onConflict: 'id', ignoreDuplicates: true });
  if (error) {
    const missing = /knowledge_bases|schema cache|does not exist/i.test(error.message);
    return NextResponse.json({ error: missing ? 'Run supabase/migrations/024_knowledge_bases.sql in Supabase first.' : error.message }, { status: missing ? 409 : 500 });
  }
  return NextResponse.json({ base: { id, title } });
}
