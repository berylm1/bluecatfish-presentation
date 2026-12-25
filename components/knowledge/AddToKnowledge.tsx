'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import Icon from '@/components/Icon';
import KbPicker from '@/components/editor/KbPicker';

/*
 * "Add to a knowledge base" (/textIngest: a document, /imageIngest: a picture), one page for both: which knowledge base,
 * the file, then one button. A document is cut into pieces the professor looks through to answer; a picture goes in the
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

export default function AddToKnowledge({ kind }: { kind: 'text' | 'picture' }) {
  const text = kind === 'text';
  const [kb, setKb] = useState('blue-catfish');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [description, setDescription] = useState('');
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ ok: boolean; title: string; more?: string } | null>(null);
  const [round, setRound] = useState(0);   // (after an upload the knowledge base's count is asked for again)
  const input = useRef<HTMLInputElement>(null);

  const pick = (f: File | undefined | null) => {
    if (!f) return;
    const ext = f.name.split('.').pop()?.toLowerCase() ?? '';
    if (text ? !DOCS.includes(ext) : !f.type.startsWith('image/')) {
      setSaid({ ok: false, title: text ? `“${f.name}” isn’t a PDF, Word or text file.` : `“${f.name}” isn’t a picture.`, more: text ? 'Save it as one of those, then choose it again. (An old .doc: save it as .docx.)' : undefined });
      return;
    }
    if (preview) URL.revokeObjectURL(preview);
    setPreview(text ? null : URL.createObjectURL(f));
    setFile(f); setSaid(null);
  };
  const clear = () => { if (preview) URL.revokeObjectURL(preview); setPreview(null); setFile(null); if (input.current) input.current.value = ''; };

  const upload = async () => {
    if (!file || busy) return;
    setBusy(true); setSaid(null);
    try {
      let res: Response;
      if (text) {
        res = await fetch('/api/embed', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(await signedIn()) },
          body: JSON.stringify({ file: await base64(file), fileType: file.name.split('.').pop()?.toLowerCase(), fileName: file.name, kb }) });
      } else {
        const form = new FormData();
        form.append('file', file);
        if (description.trim()) form.append('description', description.trim());
        form.append('kb', kb);
        res = await fetch('/api/image-Ingest', { method: 'POST', headers: await signedIn(), body: form });
      }
      const d = await res.json().catch(() => null);
      // (was: an upload that failed still said "Done! Embedded undefined chunks")
      if (!res.ok || !d || d.error) throw new Error(d?.error ?? (res.status === 413 ? 'The file is too big for one upload. Split it into smaller ones.' : `The upload didn’t work (${res.status})`));
      setSaid(text ? { ok: true, title: `Added “${file.name}”.`, more: typeof d.chunks === 'number' ? `${d.chunks} piece${d.chunks === 1 ? '' : 's'} the professor can now look through.` : undefined }
        : { ok: true, title: `Added “${file.name}”.`, more: d.description ? `Its description: ${d.description}` : undefined });
      clear(); setDescription(''); setRound((n) => n + 1);
    } catch (e) {
      setSaid({ ok: false, title: 'It wasn’t added.', more: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };

  const tab = (on: boolean) => `h-10 px-4 rounded-lg flex items-center gap-2 text-[15px] font-semibold ${on ? 'bg-white text-slate-950' : 'text-white hover:bg-white/15'}`;
  return (
    <main className="min-h-[calc(100vh-56px)] flex flex-col items-center px-5 py-10 text-white" data-add-knowledge={kind}>
      <div className="w-full max-w-2xl flex flex-col gap-6">
        <header className="flex flex-col gap-2">
          <h1 className="text-3xl font-bold">Add to a knowledge base</h1>
          <p className="text-lg text-slate-200">{text ? 'The professor answers learners’ questions from what’s in here.' : 'The editor and the AI pick pictures for slides from here.'}</p>
        </header>
        <nav className="self-start flex gap-1 p-1 rounded-xl bg-white/10" aria-label="What to add">
          <Link href="/textIngest" aria-current={text ? 'page' : undefined} className={tab(text)}><Icon name="text" size={17} /> A document</Link>
          <Link href="/imageIngest" aria-current={text ? undefined : 'page'} className={tab(!text)}><Icon name="image" size={17} /> A picture</Link>
        </nav>

        <section className="flex gap-4"><span className={step} aria-hidden>1</span><div className="flex-1 min-w-0"><KbPicker key={round} value={kb} onChange={setKb} pictures={!text} dark /></div></section>

        <section className="flex gap-4">
          <span className={step} aria-hidden>2</span>
          <div className="flex-1 min-w-0 flex flex-col gap-2">
            <h2 className="text-base font-semibold leading-7">{text ? 'Which document' : 'Which picture'}</h2>
            <button type="button" onClick={() => input.current?.click()} data-drop
              onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files?.[0]); }}
              className={`w-full min-h-44 rounded-2xl border-2 border-dashed p-5 flex flex-col items-center justify-center gap-2 text-center ${over ? 'border-cyan-300 bg-cyan-300/20' : file ? 'border-cyan-300 bg-white/10' : 'border-white/50 bg-white/5 hover:bg-white/10 hover:border-white'}`}>
              {file ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {preview ? <img src={preview} alt="" className="max-h-52 rounded-lg" /> : <Icon name="book" size={30} className="text-cyan-300" />}
                  <span className="text-lg font-semibold [overflow-wrap:anywhere]">{file.name}</span>
                  <span className="text-sm text-slate-200 underline">Choose another</span>
                </>
              ) : (
                <>
                  <Icon name="upload" size={30} className="text-cyan-300" />
                  <span className="text-lg font-semibold">Drop a file here, or click to choose one</span>
                  <span className="text-sm text-slate-200">{text ? 'PDF, Word (.docx) or plain text' : 'JPG, PNG, WebP or GIF'}</span>
                </>
              )}
            </button>
            <input ref={input} type="file" hidden accept={text ? '.pdf,.docx,.txt' : 'image/*'} onChange={(e) => pick(e.target.files?.[0])} aria-label={text ? 'A document' : 'A picture'} />
            {text && <p className="text-sm text-slate-200">Adding a file that’s already there (the same name) replaces it.</p>}
          </div>
        </section>

        {!text && (
          <section className="flex gap-4">
            <span className={step} aria-hidden>3</span>
            <label className="flex-1 min-w-0 flex flex-col gap-2">
              <span className="text-base font-semibold leading-7">What it shows <span className="font-normal text-slate-200">(leave it empty and the AI writes it)</span></span>
              <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} placeholder="A blue catfish eating young blue crabs in shallow water"
                className="w-full rounded-lg bg-white text-slate-950 placeholder:text-slate-500 px-3 py-2 text-base outline-none focus:ring-4 focus:ring-cyan-400" />
            </label>
          </section>
        )}

        <div className="pl-11 flex flex-col gap-4">
          <button type="button" onClick={upload} disabled={!file || busy} data-upload
            className="h-12 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-lg font-bold flex items-center justify-center gap-2.5 disabled:bg-white/15 disabled:text-slate-300">
            {busy && <span className="w-5 h-5 rounded-full border-[3px] border-slate-950/25 border-t-slate-950 animate-spin" aria-hidden />}
            {busy ? (text ? 'Reading and adding it…' : 'Adding it…') : file ? 'Add it' : 'Choose a file first'}
          </button>
          <div role="status">
            {said && (
              <div className={`rounded-xl px-4 py-3 flex gap-3 ${said.ok ? 'bg-emerald-100 text-emerald-950' : 'bg-red-100 text-red-950'}`} data-said={said.ok ? 'ok' : 'error'}>
                <Icon name={said.ok ? 'check-mark' : 'warning'} size={18} className="mt-0.5 shrink-0" />
                <p className="min-w-0"><b>{said.title}</b>{said.more && <span className="block">{said.more}</span>}</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
