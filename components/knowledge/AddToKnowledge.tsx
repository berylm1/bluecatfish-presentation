'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import Icon from '@/components/Icon';
import KbPicker from '@/components/editor/KbPicker';

/*
 * "Add to a knowledge base" (/textIngest: a document, /imageIngest: a picture), one page for both: which knowledge base,
 * the files, then one button; beside them, what's in it already. A document is cut into pieces the professor looks through to answer; a picture goes in the
 * library the editor and the AI pick from, found by its description.
 */

const DOCS = ['pdf', 'docx', 'txt'];
const step = 'w-7 h-7 shrink-0 rounded-full bg-cyan-300 text-slate-950 text-sm font-bold flex items-center justify-center';

const base64 = (file: File) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
  reader.onerror = () => reject(new Error('The file couldn’t be read'));
  reader.readAsDataURL(file);
});

/** Who's signed in, for the upload (nobody: the editor's password is enough) */
async function signedIn(): Promise<Record<string, string>> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return {};
  const { data } = await (await import('@supabase/supabase-js')).createClient(url, key).auth.getSession();
  return data.session ? { Authorization: `Bearer ${data.session.access_token}` } : {};
}

/** One file on its way in */
type Item = { key: number; file: File; preview?: string; state: 'waiting' | 'adding' | 'added' | 'failed'; note?: string };
type Inside = { more?: boolean; files: { name: string; pieces: number; at: string }[]; pictures: { url: string; description: string | null }[] };
let keys = 0;

export default function AddToKnowledge({ kind }: { kind: 'text' | 'picture' }) {
  const text = kind === 'text';
  const [kb, setKb] = useState('blue-catfish');
  const [items, setItems] = useState<Item[]>([]);
  const [description, setDescription] = useState('');
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const [round, setRound] = useState(0);   // (after an upload, what's in the knowledge base is asked for again)
  const input = useRef<HTMLInputElement>(null);
  const set = (key: number, change: Partial<Item>) => setItems((l) => l.map((x) => (x.key === key ? { ...x, ...change } : x)));

  const pick = (list: FileList | null | undefined) => {
    const files = [...(list ?? [])];
    if (!files.length || busy) return;
    const fits = (f: File) => (text ? DOCS.includes(f.name.split('.').pop()?.toLowerCase() ?? '') : f.type.startsWith('image/'));
    const no = files.filter((f) => !fits(f)).map((f) => `“${f.name}”`);
    setRefused(no.length ? `${no.join(', ')} ${no.length === 1 ? 'isn’t' : 'aren’t'} ${text ? 'PDF, Word (.docx) or text' : no.length === 1 ? 'a picture' : 'pictures'}, so ${no.length === 1 ? 'it was' : 'they were'} left out.${text && no.some((n) => /\.doc”/i.test(n)) ? ' Save an old .doc as .docx first.' : ''}` : null);
    // (what's been added goes from the list; a file chosen twice is there once)
    setItems((l) => {
      const keep = l.filter((x) => x.state !== 'added');
      return [...keep, ...files.filter((f) => fits(f) && !keep.some((x) => x.file.name === f.name && x.file.size === f.size)).map((file) => ({ key: ++keys, file, state: 'waiting' as const, preview: text ? undefined : URL.createObjectURL(file) }))];
    });
    if (input.current) input.current.value = '';
  };

  const send = async (file: File, about: string): Promise<string> => {
    let res: Response;
    if (text) {
      res = await fetch('/api/embed', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(await signedIn()) },
        body: JSON.stringify({ file: await base64(file), fileType: file.name.split('.').pop()?.toLowerCase(), fileName: file.name, kb }) });
    } else {
      const form = new FormData();
      form.append('file', file);
      if (about) form.append('description', about);
      form.append('kb', kb);
      res = await fetch('/api/image-Ingest', { method: 'POST', headers: await signedIn(), body: form });
    }
    const d = await res.json().catch(() => null);
    // (was: an upload that failed still said "Done! Embedded undefined chunks")
    if (!res.ok || !d || d.error) throw new Error(d?.error ?? (res.status === 413 ? 'Too big for one upload. Split it into smaller files.' : `The upload didn’t work (${res.status})`));
    return text ? (typeof d.chunks === 'number' ? `${d.chunks} piece${d.chunks === 1 ? '' : 's'} the professor can look through` : 'Added') : d.description ? `Described as: ${d.description}` : 'Added';
  };
  const left = items.filter((x) => x.state === 'waiting' || x.state === 'failed');
  const upload = async () => {
    if (!left.length || busy) return;
    setBusy(true); setRefused(null);
    const about = left.length === 1 ? description.trim() : '';
    // (one at a time: each can take a while, and one that fails doesn't stop the rest)
    for (const x of left) {
      set(x.key, { state: 'adding', note: undefined });
      try { set(x.key, { state: 'added', note: await send(x.file, about) }); if (about) setDescription(''); }
      catch (e) { set(x.key, { state: 'failed', note: e instanceof Error ? e.message : String(e) }); }
    }
    setRound((n) => n + 1); setBusy(false);
  };

  const tab = (on: boolean) => `h-10 px-4 rounded-lg flex items-center gap-2 text-[15px] font-semibold ${on ? 'bg-white text-slate-950' : 'text-white hover:bg-white/15'}`;
  const done = items.length > 0 && !left.length && !busy;
  return (
    <main className="min-h-[calc(100vh-56px)] px-6 py-10 text-white" data-add-knowledge={kind}>
      <div className="mx-auto max-w-[68rem] grid gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,1fr)_20rem] items-start">
        <div className="flex flex-col gap-6">
          <header className="flex flex-col gap-2">
            <h1 className="text-3xl font-bold">Add to a knowledge base</h1>
            <p className="text-lg text-slate-200">{text ? 'The professor answers learners’ questions from what’s in here.' : 'The editor and the AI pick pictures for slides from here.'}</p>
          </header>
          <nav className="self-start flex gap-1 p-1 rounded-xl bg-white/10" aria-label="What to add">
            <Link href="/textIngest" aria-current={text ? 'page' : undefined} className={tab(text)}><Icon name="text" size={17} /> Documents</Link>
            <Link href="/imageIngest" aria-current={text ? undefined : 'page'} className={tab(!text)}><Icon name="image" size={17} /> Pictures</Link>
          </nav>

          <section className="flex gap-4"><span className={step} aria-hidden>1</span><div className="flex-1 min-w-0"><KbPicker key={round} value={kb} onChange={setKb} pictures={!text} dark /></div></section>

          <section className="flex gap-4">
            <span className={step} aria-hidden>2</span>
            <div className="flex-1 min-w-0 flex flex-col gap-2">
              <h2 className="text-base font-semibold leading-7">{text ? 'Which documents' : 'Which pictures'}</h2>
              <button type="button" onClick={() => input.current?.click()} disabled={busy} data-drop
                onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files); }}
                className={`w-full rounded-2xl border-2 border-dashed p-5 flex flex-col items-center justify-center gap-2 text-center disabled:opacity-50 ${items.length ? 'min-h-24' : 'min-h-44'} ${over ? 'border-cyan-300 bg-cyan-300/20' : 'border-white/50 bg-white/5 hover:bg-white/10 hover:border-white'}`}>
                {!items.length && <Icon name="upload" size={30} className="text-cyan-300" />}
                <span className="text-lg font-semibold">{items.length ? 'Choose more, or drop them here' : 'Drop files here, or click to choose'}</span>
                <span className="text-sm text-slate-200">{text ? 'PDF, Word (.docx) or plain text' : 'JPG, PNG, WebP or GIF'}. One or several.</span>
              </button>
              <input ref={input} type="file" multiple hidden accept={text ? '.pdf,.docx,.txt' : 'image/*'} onChange={(e) => pick(e.target.files)} aria-label={text ? 'Documents' : 'Pictures'} />
              {refused && <p className="rounded-lg bg-red-100 text-red-950 px-3 py-2 text-sm" role="alert" data-said="error">{refused}</p>}
              {items.length > 0 && (
                <ul className="flex flex-col gap-2 mt-1" role="status" data-files>
                  {items.map((x) => (
                    <li key={x.key} className="rounded-xl bg-white text-slate-950 px-3 py-2.5 flex items-center gap-3" data-said={x.state === 'added' ? 'ok' : x.state === 'failed' ? 'error' : undefined}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {x.preview ? <img src={x.preview} alt="" className="w-14 h-11 rounded object-cover shrink-0" /> : <Icon name="book" size={20} className="shrink-0 text-cyan-800" />}
                      <span className="flex-1 min-w-0">
                        <span className="block font-semibold truncate">{x.file.name}</span>
                        <span className={`block text-sm ${x.state === 'failed' ? 'text-red-800' : 'text-slate-600'}`}>{x.state === 'waiting' ? 'Ready to add' : x.state === 'adding' ? (text ? 'Reading and adding it…' : 'Adding it…') : x.state === 'added' ? x.note : `It wasn’t added. ${x.note}`}</span>
                      </span>
                      {x.state === 'adding' ? <span className="w-5 h-5 shrink-0 rounded-full border-[3px] border-slate-300 border-t-cyan-700 animate-spin" aria-hidden />
                        : x.state === 'added' ? <span className="w-7 h-7 shrink-0 rounded-full bg-emerald-200 text-emerald-900 flex items-center justify-center"><Icon name="check-mark" size={14} /></span>
                        : !busy && <button type="button" onClick={() => setItems((l) => l.filter((y) => y.key !== x.key))} aria-label={`Leave out ${x.file.name}`} title="Leave it out" className="w-8 h-8 shrink-0 rounded-md hover:bg-slate-100 flex items-center justify-center"><Icon name="close" size={14} /></button>}
                    </li>
                  ))}
                </ul>
              )}
              {text && <p className="text-sm text-slate-200">Adding a document that’s already there (the same name) replaces it.</p>}
            </div>
          </section>

          {!text && (
            <section className="flex gap-4">
              <span className={step} aria-hidden>3</span>
              {left.length > 1 ? <p className="leading-7"><b>What they show:</b> the AI writes a description for each. To write one yourself, add that picture alone.</p> : (
                <label className="flex-1 min-w-0 flex flex-col gap-2">
                  <span className="text-base font-semibold leading-7">What it shows <span className="font-normal text-slate-200">(leave it empty and the AI writes it)</span></span>
                  <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} placeholder="A blue catfish eating young blue crabs in shallow water"
                    className="w-full rounded-lg bg-white text-slate-950 placeholder:text-slate-500 px-3 py-2 text-base outline-none focus:ring-4 focus:ring-cyan-400" />
                </label>
              )}
            </section>
          )}

          <div className="pl-11">
            <button type="button" onClick={upload} disabled={!left.length || busy} data-upload
              className="w-full h-12 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-lg font-bold flex items-center justify-center gap-2.5 disabled:bg-white/15 disabled:text-slate-300">
              {busy ? `Adding ${items.filter((x) => x.state === 'added').length + 1} of ${items.length}…` : done ? 'All added' : !left.length ? 'Choose a file first' : left.length === 1 ? 'Add it' : `Add all ${left.length}`}
            </button>
          </div>
        </div>
        <div className="flex flex-col gap-4 lg:sticky lg:top-6">
          {text && <TryIt key={`try-${kb}`} kb={kb} />}
          <InsideIt key={`${kb}-${round}`} kb={kb} text={text} />
        </div>
      </div>
    </main>
  );
}

/** Ask it something, as a learner would: what the professor would be handed to answer with. An answer that isn't in here
    comes from the slides, or not at all */
function TryIt({ kb }: { kb: string }) {
  const [ask, setAsk] = useState('');
  const [got, setGot] = useState<{ ask: string; pieces?: { content: string; source: string | null; similarity: number | null }[]; error?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const go = async () => {
    const q = ask.trim();
    if (!q || busy) return;
    setBusy(true);
    try {
      const d = await fetch(`/api/editor/knowledge-bases?kb=${encodeURIComponent(kb)}&ask=${encodeURIComponent(q)}`).then((r) => r.json());
      setGot({ ask: q, pieces: Array.isArray(d.pieces) ? d.pieces : undefined, error: Array.isArray(d.pieces) ? undefined : d.error ?? 'The search didn’t work' });
    } catch { setGot({ ask: q, error: 'The search didn’t work' }); }
    setBusy(false);
  };
  return (
    <aside className="rounded-2xl bg-white/10 p-4 flex flex-col gap-3" data-try>
      <h2 className="text-base font-bold">Try a question</h2>
      <p className="text-sm text-slate-200">See what the professor would find here.</p>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); go(); }}>
        <input value={ask} onChange={(e) => setAsk(e.target.value)} maxLength={500} placeholder="Do they eat crabs?" aria-label="A question to try" className="min-w-0 flex-1 h-10 px-3 rounded-md bg-white text-slate-950 placeholder:text-slate-500 text-sm outline-none focus:ring-4 focus:ring-cyan-400" />
        <button disabled={!ask.trim() || busy} className="h-10 px-3 rounded-md bg-white text-slate-950 text-sm font-semibold hover:bg-slate-200 disabled:bg-white/15 disabled:text-slate-300">{busy ? 'Looking…' : 'Try'}</button>
      </form>
      <div role="status" className="empty:hidden flex flex-col gap-2 max-h-[45vh] overflow-y-auto">
        {got?.error ? <p className="text-sm text-red-200">{got.error}</p>
          : got?.pieces && !got.pieces.length ? <p className="text-sm"><b>Nothing about “{got.ask}”.</b> The professor would answer from the slides, or say it isn’t covered.</p>
          : got?.pieces?.map((x, i) => (
            <blockquote key={i} className="rounded-lg bg-white text-slate-950 px-3 py-2 text-sm">
              <p>{x.content}</p>
              <footer className="mt-1 text-xs text-slate-600">{x.source ?? 'Added without a name'}{x.similarity !== null && `, ${x.similarity >= 0.5 ? 'close match' : x.similarity >= 0.35 ? 'fair match' : 'loose match'}`}</footer>
            </blockquote>
          ))}
      </div>
    </aside>
  );
}

/** What's in the knowledge base already, beside the form: so nothing's added twice, or hunted for in vain */
function InsideIt({ kb, text }: { kb: string; text: boolean }) {
  const [inside, setInside] = useState<Inside | { error: string } | null>(null);
  const [find, setFind] = useState('');
  useEffect(() => {
    let live = true;
    fetch(`/api/editor/knowledge-bases?inside=${encodeURIComponent(kb)}`).then((r) => r.json()).then((d) => { if (live) setInside(Array.isArray(d.files) ? d : { error: d.error ?? 'Couldn’t read what’s in it' }); })
      .catch(() => live && setInside({ error: 'Couldn’t read what’s in it' }));
    return () => { live = false; };
  }, [kb]);
  const files = inside && 'files' in inside ? inside.files.filter((f) => f.name.toLowerCase().includes(find.trim().toLowerCase())) : [];
  return (
    <aside className="rounded-2xl bg-white/10 p-4 flex flex-col gap-3" data-inside>
      <h2 className="text-base font-bold">Already in it</h2>
      {!inside ? <p className="text-sm text-slate-200">Looking…</p> : 'error' in inside ? <p className="text-sm text-red-200">{inside.error}</p>
        : text ? (inside.files.length ? (
          <>
            {inside.files.length > 8 && <input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find a document" aria-label="Find a document" className="h-9 px-3 rounded-md bg-white text-slate-950 text-sm outline-none focus:ring-4 focus:ring-cyan-400" />}
            <ul className="flex flex-col divide-y divide-white/20 max-h-[45vh] overflow-y-auto">
              {files.map((f) => <li key={f.name} className="py-2"><span className="block text-sm font-semibold [overflow-wrap:anywhere]">{f.name}</span><span className="block text-sm text-slate-200">{f.pieces} piece{f.pieces === 1 ? '' : 's'}, {new Date(f.at).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}</span></li>)}
              {inside.more && <li className="py-2 text-sm text-slate-200">There’s more: only the newest 20,000 pieces are counted here.</li>}
              {!files.length && <li className="text-sm text-slate-200">No document’s name has that in it.</li>}
            </ul>
          </>
        ) : <p className="text-sm text-slate-200">No documents yet. Until there are, the professor answers from the slides alone.</p>)
        : inside.pictures.length ? (
          <>
            <p className="text-sm text-slate-200">The newest pictures:</p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <ul className="grid grid-cols-2 gap-2">{inside.pictures.map((x) => <li key={x.url}><img src={x.url} alt={x.description ?? 'No description'} title={x.description ?? undefined} loading="lazy" className="w-full h-20 rounded-lg object-cover bg-white" /></li>)}</ul>
          </>
        ) : <p className="text-sm text-slate-200">No pictures yet.</p>}
    </aside>
  );
}
