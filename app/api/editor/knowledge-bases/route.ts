import { NextResponse } from 'next/server';
import { lazySupabaseAdmin } from '@/lib/supabase/admin';
import { editorName } from '@/lib/editorAuth';
import { KB_MIN_SIMILARITY, KB_PIECES, matchDocuments } from '@/lib/canvas/kb';
import { isKbId } from '@/lib/canvas/profile';
import { MAX } from '@/lib/rateLimits';

export const dynamic = 'force-dynamic';
const supabase = lazySupabaseAdmin();

// The knowledge bases (supabase/migrations/024_knowledge_bases.sql): each a named collection of source chunks and
// pictures that lessons search. GET → the list (with how many chunks and pictures each has); ?inside=<id> → what's in that one;
// ?ask=<question>&kb=<id> → the pieces the professor would be handed for that question. POST { id, title } → a new one.
const DEFAULTS = [{ id: 'blue-catfish', title: 'Blue Catfish' }, { id: 'shared', title: 'Shared by every lesson (pictures)' }];

const MOST = 20_000;
/** What's in one: its documents (a name, how many pieces, when) and its newest pictures */
async function inside(kb: string) {
  const files = new Map<string, { name: string; pieces: number; at: string }>();
  // (Supabase sends 1000 rows at most: every page at once, the newest MOST pieces of a very big one)
  const { count, error } = await supabase.from('documents3').select('id', { count: 'exact', head: true }).eq('kb', kb);
  if (error) throw error;
  const pages = await Promise.all(Array.from({ length: Math.ceil(Math.min(count ?? 0, MOST) / 1000) }, (_, i) =>
    supabase.from('documents3').select('id, source, created_at').eq('kb', kb).order('id', { ascending: false }).range(i * 1000, i * 1000 + 999)));
  for (const { data, error } of pages) {
    if (error) throw error;
    for (const r of (data ?? []) as { source: string | null; created_at: string }[]) {
      const name = r.source || 'Added without a name', f = files.get(name);
      if (f) { f.pieces++; if (r.created_at > f.at) f.at = r.created_at; } else files.set(name, { name, pieces: 1, at: r.created_at });
    }
  }
  const { data: pictures } = await supabase.from('images2').select('url, description').eq('kb', kb).order('id', { ascending: false }).limit(12);
  return { files: [...files.values()].sort((a, b) => b.at.localeCompare(a.at)), pictures: pictures ?? [], ...((count ?? 0) > MOST ? { more: true } : {}) };
}

/** The pieces the professor would be handed for a question: the same search, the same limits (conversational/respond) */
async function found(kb: string, ask: string) {
  const res = await fetch('https://api.openai.com/v1/embeddings', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
    body: JSON.stringify({ model: 'text-embedding-3-small', input: ask }), signal: AbortSignal.timeout(10_000),
  });
  const embedding = (await res.json().catch(() => null))?.data?.[0]?.embedding;
  if (!embedding) throw new Error(`embedding failed (${res.status})`);
  return (await matchDocuments(embedding, KB_PIECES, [kb])).filter((d) => typeof d.similarity !== 'number' || d.similarity >= KB_MIN_SIMILARITY)
    .map((d) => ({ content: d.content ?? '', source: d.source ?? d.metadata?.source ?? null, similarity: d.similarity ?? null }));
}

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const ask = params.get('ask')?.trim().slice(0, MAX.question);
  if (ask) {
    const id = params.get('kb') ?? '';
    if (!isKbId(id)) return NextResponse.json({ error: 'No such knowledge base' }, { status: 400 });
    try { return NextResponse.json({ pieces: await found(id, ask) }); }
    catch (e) { console.error('knowledge base, a question:', e); return NextResponse.json({ error: 'The search didn’t work. Try again in a moment.' }, { status: 500 }); }
  }
  const kb = params.get('inside');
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
