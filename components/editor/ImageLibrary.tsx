'use client';

import Icon from '@/components/Icon';
import { useCallback, useEffect, useRef, useState } from 'react';
import { IMAGE_DRAG_TYPE } from './EditCanvas';
import { segment, segments } from './ui';

type Img = { url: string; description: string; credit?: string; creditUrl?: string };
/** A free picture found outside (lib/canvas/openPictures.ts), before it's in the library */
type Found = { source: string; id: string; title: string; thumb: string; page: string; author: string; license: string };

/*
 * The pictures, in a tray along the bottom of the canvas: this lesson's (with search), free ones from outside, or an
 * upload (which gets its description written). Click one to add it to the slide, or drag it to where it goes.
 * (Was: a tab in the side panel, whose pictures ran off sideways.)
 */
export default function ImageLibrary({
  onAdd,
  mode = 'add',
  slide,
  lesson,
  kb,
  onSuggestPlaces,
  onClose,
}: {
  onAdd: (img: Img) => void;
  /** Put the tray away */
  onClose: () => void;
  /** "Suggest where they go": the AI looks at every slide again for a picture from the library (on the next save) */
  onSuggestPlaces?: () => void;
  /** The knowledge base an upload goes in (the lesson's own; not given: the blue catfish lesson's) */
  kb?: string;
  /** The lesson being edited: its knowledge bases' pictures (and the shared ones) */
  lesson?: string;
  /** 'background': picking a slide background instead of adding an element; 'activity': a hands-on box's picture */
  mode?: 'add' | 'background' | 'activity';
  /** "Find a picture for this slide": what the slide says, its topic and the pictures already on it */
  slide?: { words: string; topic?: string; has: string[] };
}) {
  const [q, setQ] = useState('');
  const [images, setImages] = useState<Img[]>([]);
  const [status, setStatus] = useState<string | null>('Loading…');
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async (query: string) => {
    setStatus(query ? 'Searching…' : 'Loading…');
    try {
      const params = new URLSearchParams({ ...(query ? { q: query } : {}), ...(lesson ? { lesson } : {}) });
      const res = await fetch(`/api/editor/images${params.size ? `?${params}` : ''}`);
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setImages(data.images ?? []);
      setStatus(data.images?.length ? null : 'No images found.');
    } catch (e) {
      setStatus(`Could not load images: ${e instanceof Error ? e.message : String(e)}`);
    }
  }, [lesson]);

  useEffect(() => { load(''); }, [load]);

  const upload = async (file: File) => {
    setStatus(`Uploading ${file.name} and writing its description…`);
    try {
      const form = new FormData();
      form.append('file', file);
      if (kb) form.append('kb', kb);
      if (lesson) form.append('lesson', lesson);   // (was: every upload went into the blue catfish lesson's library, whatever the lesson)
      const res = await fetch('/api/image-Ingest', { method: 'POST', body: form });
      const data = await res.json();
      if (!res.ok || data.error) throw new Error(data.error || `Upload failed (${res.status})`);
      setImages((list) => [{ url: data.url, description: data.description ?? '' }, ...list]);
      setStatus(null);
      setTab('mine');   // (there it is, first in the lesson's pictures)
    } catch (e) {
      setStatus(`Upload failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  // Free pictures from outside: Wikimedia Commons and Openverse, openly licensed, each added with its credit
  const [tab, setTab] = useState<'mine' | 'free' | 'upload'>('mine');
  const [freeQ, setFreeQ] = useState('');
  const [freeKind, setFreeKind] = useState<'' | 'photo' | 'drawing'>('');   // just photos, or just drawings
  const [found, setFound] = useState<Found[] | null>(null);
  const [freeStatus, setFreeStatus] = useState<string | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const searchFree = async () => {
    if (!freeQ.trim()) return;
    setFreeStatus('Searching Wikimedia Commons and Openverse…'); setFound(null);
    try {
      const d = await fetch(`/api/editor/open-pictures?q=${encodeURIComponent(freeQ.trim())}${freeKind ? `&kind=${freeKind}` : ''}`).then((r) => r.json());
      if (d.error && !d.pictures?.length) throw new Error(d.error);
      setFound(d.pictures ?? []);
      setFreeStatus(d.pictures?.length ? null : 'Nothing found: try other words (what the picture shows: “pizza slices”, “measuring cup”).');
    } catch (e) {
      setFreeStatus(`Couldn't search: ${e instanceof Error ? e.message : String(e)}`);
    }
  };
  // One click: a picture for the slide being edited (this lesson's own first, then a free one the AI has looked at)
  const [finding, setFinding] = useState(false);
  const [findNote, setFindNote] = useState('');
  const findForSlide = async () => {
    if (!lesson || !slide || finding) return;
    setFinding(true); setFindNote('Looking for a picture that fits this slide: about half a minute…');
    try {
      const d = await fetch('/api/editor/open-pictures', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lesson, slideWords: slide.words, topic: slide.topic, exclude: slide.has }), signal: AbortSignal.timeout(110_000) }).then((r) => r.json());
      if (d.error) throw new Error(d.error);
      const got: Img | undefined = d.added?.[0];
      if (!got) { setFindNote(d.notes?.[0] ?? 'Nothing found this time.'); return; }
      setImages((list) => [got, ...list.filter((x) => x.url !== got.url)]);
      onAdd(got);
      setFindNote(`Added to the slide. ${d.notes?.[0] ?? ''} Ctrl+Z takes it off.`);
    } catch (e) {
      setFindNote(`Couldn’t look: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setFinding(false);
    }
  };
  const addFree = async (p: Found) => {
    if (!lesson || adding) return;
    setAdding(p.id); setFreeStatus(`Adding “${p.title}” (the AI looks at it first)…`);
    try {
      const d = await fetch('/api/editor/open-pictures', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lesson, picks: [{ source: p.source, id: p.id }] }) }).then((r) => r.json());
      if (d.error) throw new Error(d.error);
      const got: Img | undefined = d.added?.[0];
      if (!got) throw new Error(d.notes?.[0] ?? 'It wasn’t added');
      setImages((list) => [got, ...list.filter((x) => x.url !== got.url)]);
      onAdd(got);
      setFreeStatus(`Added, with its credit (${got.credit}).`);
    } catch (e) {
      setFreeStatus(e instanceof Error ? e.message : String(e));
    } finally {
      setAdding(null);
    }
  };

  const tabs = [['mine', 'This lesson'], ...(lesson ? [['free', 'Find free'] as const] : []), ['upload', 'Upload']] as const;
  const field = 'h-9 min-w-0 px-2.5 rounded-md border border-slate-400 bg-white text-sm text-slate-900 outline-none focus:border-cyan-700 focus:ring-1 focus:ring-cyan-700';
  const [row, setRow] = useState({ at: 0, of: 0 });   // the first row of pictures showing (for "Rows 1–2 of 4")
  // One line under the pictures: what's happening, or what to do
  const note = tab === 'free' ? freeStatus ?? 'From Wikimedia Commons and Openverse: free to use, with credit. One you click is copied into this lesson and added to the slide, and its credit shows on it.'
    : finding || findNote ? findNote : status ? `${status}${!images.length && lesson && status.startsWith('No images') ? ' Try Find free, or Upload.' : ''}` : null;
  return (
    <div className="w-full max-w-[860px] mx-auto rounded-t-xl border border-b-0 border-cyan-700 bg-[#eef3f7] shadow-[0_-4px_16px_rgba(15,23,42,0.12)] flex flex-col gap-2 px-3 pt-2 pb-1.5" data-images-panel>
      <div className="flex flex-wrap items-center gap-2">
        <button onClick={onClose} className="h-9 pr-1 flex items-center gap-1.5 text-sm font-bold text-cyan-800 hover:text-cyan-950" aria-expanded title="Put the pictures away" data-pictures-tab><Icon name="image" size={17} /> Pictures <Icon name="chevron-down" size={14} /></button>
        <div className={segments} role="tablist" aria-label="Where the picture comes from">
          {tabs.map(([id, name]) => <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} data-images-tab={id} className={segment(tab === id)}>{name}</button>)}
        </div>
        {tab === 'mine' && (
          <>
            <form onSubmit={(e) => { e.preventDefault(); load(q.trim()); }} className="flex-1 min-w-32 max-w-56">
              <input type="search" value={q} onChange={(e) => { setQ(e.target.value); if (!e.target.value && q) load(''); }} placeholder="Search…" aria-label="Search this lesson’s pictures (Enter)" title="Type what it shows, then press Enter" className={`${field} w-full`} />
            </form>
            {lesson && slide && mode === 'add' && (
              <button onClick={() => void findForSlide()} disabled={finding || !slide.words.trim()} data-find-for-slide
                className="h-9 px-3 rounded-md border border-violet-400 bg-white hover:bg-violet-50 text-violet-800 text-sm font-semibold disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap"
                title="The AI looks at what this slide teaches and adds one picture that fits: from this lesson’s pictures, or a free one with its credit">
                {finding ? <span className="w-3.5 h-3.5 rounded-full border-2 border-violet-200 border-t-violet-700 animate-spin" aria-hidden /> : <Icon name="sparkle" size={15} />}
                {finding ? 'Finding a picture…' : 'Find one for this slide'}
              </button>
            )}
          </>
        )}
        {tab === 'free' && (
          <>
            <form onSubmit={(e) => { e.preventDefault(); void searchFree(); }} className="flex-1 min-w-40 max-w-72 flex gap-1">
              <input value={freeQ} onChange={(e) => setFreeQ(e.target.value)} placeholder="What it shows: a river…" aria-label="Find free pictures" className={`${field} flex-1`} />
              <button className="h-9 px-3 rounded-md bg-cyan-700 hover:bg-cyan-800 text-white text-sm font-semibold">Find</button>
            </form>
            <select value={freeKind} onChange={(e) => setFreeKind(e.target.value as typeof freeKind)} className={field} aria-label="What kind of picture" data-free-kind>
              <option value="">Any kind</option><option value="photo">Photos</option><option value="drawing">Drawings</option>
            </select>
          </>
        )}
        {tab !== 'upload' && row.of > ROWS && <span className="ml-auto text-sm text-slate-700 whitespace-nowrap tabular-nums" data-row-count>Rows <b>{row.at}–{Math.min(row.of, row.at + ROWS - 1)}</b> of {row.of}</span>}
      </div>
      {mode !== 'add' && (
        <p className="text-sm font-semibold text-[#134e5e] bg-[#d5e6ef] rounded-md px-2.5 py-1" data-pick-for={mode}>
          {mode === 'activity' ? 'Click a picture to use it in the hands-on box.' : 'Click a picture to use it as this slide’s background.'}
        </p>
      )}

      {tab === 'mine' && (
        <PictureRows key="mine" onRow={setRow} items={images.map((img) => ({
          key: img.url, src: img.url, alt: img.description, title: `${img.description}${img.credit ? ` (${img.credit})` : ''}`, onClick: () => onAdd(img),
          onDragStart: mode === 'add' ? (e) => e.dataTransfer.setData(IMAGE_DRAG_TYPE, JSON.stringify(img)) : undefined,
        }))} />
      )}
      {tab === 'free' && lesson && (
        <div data-free-pictures>
          <PictureRows key="free" onRow={setRow} items={(found ?? []).map((p) => ({
            key: `${p.source}|${p.id}`, src: p.thumb, alt: p.title, title: `${p.title}\n${p.author || 'Unknown author'} · ${p.license}`, tag: p.license, busy: adding === p.id, disabled: !!adding, onClick: () => void addFree(p),
          }))} />
        </div>
      )}
      {tab === 'upload' && (
        <div className="h-[116px] flex justify-center gap-3">
          <button onClick={() => fileRef.current?.click()} className="flex-1 max-w-xl rounded-lg border-2 border-dashed border-slate-500 bg-white text-sm font-semibold text-slate-900 hover:border-cyan-700" data-upload>
            Choose a picture to upload
            <span className="block text-xs font-normal text-slate-600 mt-1">JPG, PNG, WebP or GIF, up to 10 MB. The AI writes its description.</span>
          </button>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ''; }} />
          {/* (the blue catfish lesson's own authored deck: a one-time import) */}
          {(!lesson || /^blue-catfish/.test(lesson)) && (
      <button
        onClick={async () => {
          if (!window.confirm('Add the 18 slides from the authored PDF deck (public/deck) to the image library? Already-added ones are skipped.')) return;
          setStatus('Adding the PDF deck slides (this takes a minute)…');
          try {
            const d = await fetch('/api/editor/import-deck-images', { method: 'POST' }).then((r) => r.json());
            if (d.error) throw new Error(d.error);
            const fails = (d.results ?? []).filter((r: { status: string }) => r.status.startsWith('failed'));
            setStatus(`Added ${d.added} slide(s).${fails.length ? ` ${fails.length} failed: ${fails[0].status}` : ''}`);
            load('');
          } catch (e) {
            setStatus(`Couldn't add them: ${e instanceof Error ? e.message : String(e)}`);
          }
        }}
        className="self-start px-2.5 py-1.5 rounded-md text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-400"
        title="One-time import of the authored slide images"
      >
        ＋ Add the PDF deck slides to the library
      </button>
          )}
        </div>
      )}

      <p className="text-xs text-slate-600 min-h-4 leading-4 truncate" role="status" title={note ?? undefined} data-pictures-note>
        {note ?? (tab === 'upload' ? null : mode !== 'add' ? null : <>Click a picture to add it to the slide, or drag it where you want it.
          {onSuggestPlaces && images.length > 0 && <> <button onClick={onSuggestPlaces} data-suggest-places className="font-semibold text-violet-800 underline hover:text-violet-950"
            title="The AI looks at every slide again when you save, and suggests pictures from this library for the ones they fit. You say yes or no to each, in Review.">Suggest where these pictures go</button></>}</>)}
      </p>
    </div>
  );
}

type Tile = { key: string; src: string; alt: string; title: string; tag?: string; busy?: boolean; disabled?: boolean; onClick: () => void; onDragStart?: (e: React.DragEvent) => void };
const ROWS = 2, GAP = 8, USUAL = 1.45;   // rows showing at once, the room between two pictures, and how wide a picture usually is for its height

/**
 * Pictures in two short rows, one above the other, so the eye takes them in at a glance (was: one row right across the
 * window): roll the mouse wheel (or press the arrows) for the next row. How many go in a row depends only on the room, so none changes row while they load.
 */
function PictureRows({ items, onRow }: { items: Tile[]; onRow: (r: { at: number; of: number }) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [perRow, setPerRow] = useState(5);
  const [tall, setTall] = useState(100);   // a row's height (less in a low window, to leave the slide its room)
  const [first, setFirst] = useState(0);   // the picture that starts the row showing
  const [shape, setShape] = useState<Record<string, number>>({});   // each picture's width for its height, once it has loaded
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => {
      const t = window.innerHeight < 760 ? 62 : window.innerHeight < 860 ? 78 : 100;
      setTall(t);
      if (el.clientWidth) setPerRow(Math.max(2, Math.round((el.clientWidth + GAP) / (t * USUAL + GAP))));
    };
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    window.addEventListener('resize', fit);
    return () => { ro.disconnect(); window.removeEventListener('resize', fit); };
  }, []);
  const rows = Math.max(1, Math.ceil(items.length / perRow));
  const last = Math.max(0, rows - ROWS);   // the furthest down it goes: two full rows still showing
  const at = Math.min(last, Math.floor(first / perRow));
  const go = useCallback((by: number) => setFirst(Math.max(0, Math.min(last, at + by)) * perRow), [last, at, perRow]);
  useEffect(() => { onRow({ at: at + 1, of: items.length ? rows : 0 }); }, [onRow, at, rows, items.length]);
  // The first picture changed (a search, an upload): from the start again
  const start = items[0]?.key;
  useEffect(() => { setFirst(0); }, [start]);
  // The wheel: a row for each notch (a trackpad's slide sends dozens of small ones: a row for each stretch of it)
  const wheel = useRef({ sum: 0, until: 0 });
  useEffect(() => {
    const el = box.current?.parentElement;
    if (!el) return;
    const roll = (e: WheelEvent) => {
      if (e.ctrlKey) return;   // (zooming the page)
      e.preventDefault();
      const w = wheel.current;
      if (e.timeStamp < w.until) return;
      const by = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (Math.sign(by) !== Math.sign(w.sum)) w.sum = 0;
      w.sum += by * (e.deltaMode ? 40 : 1);
      if (Math.abs(w.sum) < 40) return;
      w.until = e.timeStamp + (Math.abs(by) >= 100 || e.deltaMode ? 140 : 420);
      go(w.sum > 0 ? 1 : -1);
      w.sum = 0;
    };
    el.addEventListener('wheel', roll, { passive: false });
    return () => el.removeEventListener('wheel', roll);
  }, [go]);
  const shown = Array.from({ length: Math.min(ROWS, rows) }, (_, r) => items.slice((at + r) * perRow, (at + r + 1) * perRow));
  const arrow = 'flex-1 w-9 rounded-md border border-slate-400 bg-white hover:border-cyan-700 hover:text-cyan-800 text-slate-800 flex items-center justify-center disabled:opacity-35 disabled:pointer-events-none';
  return (
    <div className="flex gap-2" style={{ height: tall * ROWS + GAP }} data-image-library>
      <div ref={box} className="flex-1 min-w-0 flex flex-col" style={{ gap: GAP }}>
        {shown.map((line, r) => <div key={r} className="flex overflow-hidden" style={{ gap: GAP, height: tall }} data-picture-row>{line.map((t) => {
          const wide = tall * Math.min(2.4, Math.max(0.6, shape[t.key] ?? USUAL));
          return (
            <button key={t.key} draggable={!!t.onDragStart} onDragStart={t.onDragStart} onClick={t.onClick} disabled={t.disabled} title={t.title} data-picture
              className={`group relative h-full min-w-0 rounded-md overflow-hidden bg-white border hover:border-cyan-700 hover:ring-2 hover:ring-cyan-700 ${t.busy ? 'border-cyan-700 opacity-60' : 'border-slate-300'}`}
              style={{ flex: `${wide} 1 ${wide}px`, maxWidth: wide * 1.2 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={t.src} alt={t.alt} draggable={false} className="block w-full h-full object-cover"
                onLoad={(e) => { const im = e.currentTarget; if (im.naturalHeight) { const r = im.naturalWidth / im.naturalHeight; setShape((was) => (was[t.key] === r ? was : { ...was, [t.key]: r })); } }} />
              {t.tag && <span className="absolute left-0 bottom-0 px-1 bg-black/70 text-xs text-white">{t.tag}</span>}
            </button>
          );
        })}</div>)}
      </div>
      {rows > ROWS && (
        <div className="flex flex-col gap-1.5">
          <button className={arrow} disabled={at === 0} onClick={() => go(-1)} aria-label="The row before" title="The row before (or roll the wheel up)"><Icon name="chevron-down" size={18} className="rotate-180" /></button>
          <button className={arrow} disabled={at >= last} onClick={() => go(1)} aria-label="The next row" title="The next row (or roll the wheel down)"><Icon name="chevron-down" size={18} /></button>
        </div>
      )}
    </div>
  );
}
