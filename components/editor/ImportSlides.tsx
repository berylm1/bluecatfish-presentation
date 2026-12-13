'use client';

import { useState } from 'react';
import Icon from '@/components/Icon';
import type { ImportedDeck } from '@/lib/canvas/pptx';

/*
 * "Start from your slides" (the New lesson window): a PowerPoint file (.pptx; Google Slides: File → Download →
 * Microsoft PowerPoint) read here in the browser (lib/canvas/pptx.ts), then:
 *   1. the lesson, empty (app/api/editor/import-slides, start)
 *   2. its pictures, made smaller and uploaded to its library one by one (app/api/image-Ingest: each one checked for a
 *      children's lesson and described; one that can't be used is left out)
 *   3. its slides: the AI plans its details and topics, writes what the teacher says, adds a hands-on slide per topic
 *   4. "Make the slides livelier" (on unless unticked): each slide, a few at a time, gets a picture if it has none and is
 *      written again with short words, a drawn visual where it helps and the teacher explaining more; then all saved at once
 * The editor then opens it; Save does the rest (voices, the classmates' questions, the quiz).
 */

const box = 'w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:border-cyan-500 outline-none';
const lbl = 'block text-sm font-medium text-slate-700 mt-4 mb-1';
const primary = 'px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-700 text-white text-sm font-semibold disabled:opacity-50';
const secondary = 'px-4 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-sm';

const MAX_FILE = 200 * 1024 * 1024;   // (it stays on this computer: only its pictures, made smaller, are sent)
const PICTURE_TYPES: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp' };
const MAX_SIDE = 1600;

/** A picture made smaller (at most 1600 px a side) as a JPEG or WebP, or null (a kind the browser can't draw: EMF, TIFF…) */
async function smaller(bytes: Uint8Array, type: string): Promise<Blob | null> {
  try {
    const bitmap = await createImageBitmap(new Blob([bytes as BlobPart], { type }));
    const k = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * k));
    canvas.height = Math.max(1, Math.round(bitmap.height * k));
    const g = canvas.getContext('2d');
    if (!g) return null;
    if (type !== 'image/png' && type !== 'image/gif' && type !== 'image/webp') { g.fillStyle = '#fff'; g.fillRect(0, 0, canvas.width, canvas.height); }
    g.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return await new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/webp', 0.86));
  } catch {
    return null;
  }
}

export default function ImportSlides({ onBack, onCreated }: {
  onBack: () => void;
  onCreated: (lesson: { id: string; title: string }, notes: string[]) => void;
}) {
  const [deck, setDeck] = useState<(ImportedDeck & { file: string }) | null>(null);
  const [title, setTitle] = useState('');
  const [ages, setAges] = useState('');
  const [livelier, setLivelier] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const read = async (f: File) => {
    setError('');
    if (!/\.pptx$/i.test(f.name)) { setError('Use a PowerPoint file (.pptx). From Google Slides: File → Download → Microsoft PowerPoint (.pptx).'); return; }
    if (f.size > MAX_FILE) { setError('That file is over 200 MB.'); return; }
    setBusy('Reading the slides…');
    try {
      const { readPptx } = await import('@/lib/canvas/pptx');
      const d = await readPptx(await f.arrayBuffer(), (s) => new DOMParser().parseFromString(s, 'application/xml'));
      setDeck({ ...d, file: f.name });
      setTitle(d.title || f.name.replace(/\.pptx$/i, ''));
    } catch (e) {
      setError(`That file couldn’t be read (${e instanceof Error ? e.message : String(e)}).`);
    } finally {
      setBusy('');
    }
  };

  const make = async () => {
    if (!deck) return;
    setError('');
    const notes: string[] = [];
    try {
      setBusy('Making the lesson…');
      const post = async (body: unknown) => {
        const res = await fetch('/api/editor/import-slides', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        const d = await res.json().catch(() => ({}));
        if (!res.ok || d.error) throw new Error(d.error ?? `HTTP ${res.status}`);
        return d;
      };
      const { lesson } = await post({ start: { title } });
      // The pictures, each once (the same picture on two slides: one upload)
      const paths = [...new Set(deck.slides.flatMap((s) => s.pictures.map((p) => p.path)))];
      const urls = new Map<string, { url: string; description: string }>();
      let left = 0;
      for (const [k, path] of paths.entries()) {
        setBusy(`Adding the pictures (${k + 1} of ${paths.length}): each is checked for a children’s lesson and described…`);
        const type = PICTURE_TYPES[path.split('.').pop()?.toLowerCase() ?? ''];
        const bytes = type ? await deck.picture(path) : null;
        const blob = bytes && type ? await smaller(bytes, type) : null;
        if (!blob) { left++; continue; }
        const form = new FormData();
        form.append('file', new File([blob], `slide-picture-${k + 1}.webp`, { type: blob.type || 'image/webp' }));
        form.append('kb', lesson.id);
        form.append('lesson', lesson.id);
        try {
          const res = await fetch('/api/image-Ingest', { method: 'POST', body: form });
          const d = await res.json().catch(() => ({}));
          if (!res.ok || d.error || typeof d.url !== 'string') { left++; continue; }
          urls.set(path, { url: d.url, description: typeof d.description === 'string' ? d.description : '' });
        } catch {
          left++;
        }
      }
      if (left) notes.push(`${left} picture${left === 1 ? ' was' : 's were'} left out (a kind that can’t be shown on the web, or not right for a children’s lesson).`);
      setBusy('Writing what the teacher says and the hands-on activities (about a minute)…');
      const slides = deck.slides.map((s) => ({
        texts: s.texts,
        pictures: s.pictures.flatMap((p) => {
          const up = urls.get(p.path);
          return up ? [{ src: up.url, alt: p.alt || up.description.slice(0, 300), x: p.x, y: p.y, w: p.w, h: p.h }] : [];
        }),
        notes: s.notes,
      }));
      const made = await post({ lesson: lesson.id, slides, ages: /^\d{1,2}-\d{1,2}$/.test(ages) ? ages : '' });
      // 4. Livelier slides: 4 at a time; one that can't be done stays as it came from the PowerPoint
      const plain: string[] = livelier && Array.isArray(made.plain) ? made.plain.filter((x: unknown) => typeof x === 'string') : [];
      if (plain.length) {
        const done = new Map<string, any>();
        const pics = (sl: any): string[] => (Array.isArray(sl?.elements) ? sl.elements : []).flatMap((e: any) => (e?.type === 'image' && typeof e.src === 'string' ? [e.src] : []));
        const usedBy = (except: string) => [...done].flatMap(([k, sl]) => (k === except ? [] : pics(sl)));
        let next = 0, finished = 0;
        const say = () => setBusy(`Making the slides livelier (${finished} of ${plain.length}): short words, a picture or drawing, and the teacher explaining more. A few minutes…`);
        const liven = async (sid: string) => {
          try {
            const res = await fetch('/api/editor/import-slides', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lesson: lesson.id, liven: sid, exclude: usedBy(sid) }), signal: AbortSignal.timeout(130_000) });
            const d = await res.json().catch(() => ({}));
            if (res.ok && d.slide && !/^Left as it was/.test(String(d.note ?? ''))) done.set(sid, d.slide);
          } catch { /* (stays as it came) */ }
        };
        say();
        await Promise.all(Array.from({ length: Math.min(4, plain.length) }, async () => {
          while (next < plain.length) { await liven(plain[next++]); finished++; say(); }
        }));
        // Two slides done at the same moment can pick the same picture: the later one is made again, without it (once)
        const seen = new Set<string>();
        const twice = plain.filter((sid) => { const p = pics(done.get(sid)); const dup = p.some((u) => seen.has(u)); p.forEach((u) => seen.add(u)); return dup; });
        for (const sid of twice) { setBusy('Making the slides livelier: a different picture for a slide that had the same one as another…'); await liven(sid); }
        const failed = plain.length - done.size;
        if (done.size) {
          setBusy('Saving the livelier slides…');
          await post({ lesson: lesson.id, livened: [...done.values()] });
        }
        if (failed) notes.push(`${failed} slide${failed === 1 ? ' was' : 's were'} left as in the PowerPoint (use Rewrite on ${failed === 1 ? 'it' : 'them'} to try again).`);
      }
      onCreated(made.lesson ?? lesson, [...notes, ...(Array.isArray(made.notes) ? made.notes : []),
        'Save the lesson to record the teacher’s voice and make the classmates’ questions, the quiz and the helpers.']);
    } catch (e) {
      setError(`The lesson couldn’t be made (${e instanceof Error ? e.message : String(e)}).`);
      setBusy('');
    }
  };

  if (busy && deck) {
    return (
      <div className="py-8 flex flex-col items-center gap-4 text-center">
        <div className="w-10 h-10 rounded-full border-4 border-slate-300 border-t-slate-900 animate-spin" aria-hidden />
        <p className="text-sm text-slate-600 max-w-md" role="status">{busy}</p>
        <p className="text-xs text-slate-400">Keep this tab open. The editor opens the lesson when it’s ready.</p>
      </div>
    );
  }
  const pictures = deck ? new Set(deck.slides.flatMap((s) => s.pictures.map((p) => p.path))).size : 0;
  const withNotes = deck ? deck.slides.filter((s) => s.notes).length : 0;
  return (
    <div data-import-slides>
      {!deck ? (
        <>
          <p className="text-sm text-slate-600 mt-2">A PowerPoint file becomes a lesson the teacher talks through: what to say for each slide (from the slide and your speaker notes), a hands-on activity in each part, and the classmates. The file stays on this computer; only its pictures are uploaded.</p>
          <p className="text-xs text-slate-500 mt-2">From Google Slides: File → Download → Microsoft PowerPoint (.pptx).</p>
          <label className={`${primary} mt-4 inline-flex items-center gap-2 cursor-pointer`}>
            <Icon name="upload" size={16} /> {busy || 'Choose a .pptx file'}
            <input type="file" accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation" className="hidden" disabled={!!busy}
              onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) read(f); }} data-import-file />
          </label>
        </>
      ) : (
        <>
          <p className="text-sm text-slate-700 mt-2" data-import-summary>
            <b>{deck.slides.length}</b> slide{deck.slides.length === 1 ? '' : 's'} from {deck.file}: <b>{pictures}</b> picture{pictures === 1 ? '' : 's'}, speaker notes on <b>{withNotes}</b>
            {deck.skipped ? <> ({deck.skipped} left out: hidden, empty, or past {60})</> : null}.
          </p>
          <label className={lbl}>The lesson’s name</label>
          <input className={box} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} />
          <label className={lbl}>Ages (optional: left empty, the AI works it out from the slides)</label>
          <input className={`${box} w-40`} value={ages} onChange={(e) => setAges(e.target.value.replace(/[^\d-]/g, '').slice(0, 5))} placeholder="e.g. 8-12" />
          <label className="mt-4 flex items-start gap-2 text-sm text-slate-700 cursor-pointer">
            <input type="checkbox" className="mt-1" checked={livelier} onChange={(e) => setLivelier(e.target.checked)} data-import-livelier />
            <span><b>Make the slides livelier</b>: short words on each slide, a picture or drawing where it helps, and the teacher explaining more (a few minutes more). Untick to keep your slides as they are.</span>
          </label>
          <ul className="mt-4 max-h-40 overflow-y-auto text-xs text-slate-600 border border-slate-200 rounded-lg divide-y">
            {deck.slides.map((s, i) => (
              <li key={i} className="px-2 py-1 truncate">{i + 1}. {s.texts.find((t) => t.title)?.text ?? s.texts[0]?.text ?? '(pictures)'}{s.notes ? ' · notes' : ''}</li>
            ))}
          </ul>
        </>
      )}
      {error && <p className="mt-4 text-sm text-red-600" role="alert">{error}</p>}
      <div className="mt-6 flex items-center justify-between">
        <button className={secondary} onClick={deck ? () => setDeck(null) : onBack}>Back</button>
        {deck && <button className={primary} onClick={make} disabled={!title.trim()} data-import-make>Make the lesson</button>}
      </div>
    </div>
  );
}
