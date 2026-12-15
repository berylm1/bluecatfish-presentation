/*
 * Turn existing slides into a lesson: a PowerPoint file (.pptx; Google Slides: File → Download → Microsoft PowerPoint)
 * read in the editor's browser (it never goes to the server whole: a deck with pictures is often over the 4 MB the
 * server takes, and the file is only ever opened on the editor's own computer). Each slide's text boxes (the title
 * apart), where they are, its pictures and its speaker notes; app/api/editor/import-slides makes the lesson from them.
 *
 * A .pptx is a zip of XML files: ppt/presentation.xml (the slide size, the slides in order), ppt/slides/slideN.xml (its
 * shapes), each with a _rels file saying where its pictures, layout and notes are. A placeholder (a title, a body) often
 * has no position of its own: it's the layout's, else the master's. Positions are in EMU, turned into % of the slide.
 */
import JSZip from 'jszip';

export type ImportedText = { text: string; title: boolean; x: number; y: number; w: number; h: number };
export type ImportedPicture = { path: string; x: number; y: number; w: number; h: number; alt: string };
export type ImportedSlide = { texts: ImportedText[]; pictures: ImportedPicture[]; notes: string };
export type ImportedDeck = {
  title: string;
  slides: ImportedSlide[];
  /** The skipped: hidden slides, slides past the limit */
  skipped: number;
  /** A picture's bytes (its path in the file), or null */
  picture: (path: string) => Promise<Uint8Array | null>;
};

export const PPTX_MAX_SLIDES = 60;
const MAX_XML = 3_000_000;   // characters: a part bigger than this isn't a normal slide (skipped)
const MAX_TEXT = 1200;       // per text box
const MAX_NOTES = 3000;      // per slide

type Box = { x: number; y: number; w: number; h: number };
type El = Element;
/** The child elements named `name` (e.g. "p:sp"), not deeper */
const kids = (el: El | null | undefined, name: string): El[] => (el ? Array.from(el.childNodes).filter((n): n is El => n.nodeType === 1 && (n as El).nodeName === name) : []);
const kid = (el: El | null | undefined, ...path: string[]): El | null => {
  let cur: El | null | undefined = el;
  for (const p of path) cur = kids(cur, p)[0];
  return cur ?? null;
};
/** All the elements named `name` inside */
const all = (el: El | Document | null | undefined, name: string): El[] => (el ? Array.from(el.getElementsByTagName(name)) : []);
const num = (v: string | null | undefined) => (v && /^-?\d+$/.test(v) ? Number(v) : NaN);

/** A part's path, from a relationship's target (relative to the part's folder) */
function resolve(from: string, target: string): string {
  if (target.startsWith('/')) return target.slice(1);
  const parts = from.split('/').slice(0, -1);
  for (const seg of target.split('/')) {
    if (seg === '..') parts.pop();
    else if (seg && seg !== '.') parts.push(seg);
  }
  return parts.join('/');
}

/** Its xfrm as a box in EMU (a:xfrm or p:xfrm), or null */
function xfrmBox(x: El | null): Box | null {
  const off = kid(x, 'a:off');
  const ext = kid(x, 'a:ext');
  const b = { x: num(off?.getAttribute('x')), y: num(off?.getAttribute('y')), w: num(ext?.getAttribute('cx')), h: num(ext?.getAttribute('cy')) };
  return Object.values(b).every(Number.isFinite) && b.w > 0 && b.h > 0 ? b : null;
}

/** A placeholder's kind and number (a shape's p:nvSpPr/p:nvPr/p:ph, or a picture's) */
function placeholderOf(shape: El): { type: string; idx: string } | null {
  const nv = kid(shape, 'p:nvSpPr', 'p:nvPr') ?? kid(shape, 'p:nvPicPr', 'p:nvPr') ?? kid(shape, 'p:nvGraphicFramePr', 'p:nvPr');
  const ph = kid(nv, 'p:ph');
  return ph ? { type: ph.getAttribute('type') ?? 'body', idx: ph.getAttribute('idx') ?? '' } : null;
}
const isTitle = (type: string) => type === 'title' || type === 'ctrTitle';
// (the date, the footer, the slide number: not the lesson's)
const SKIP_PLACEHOLDERS = new Set(['dt', 'ftr', 'sldNum', 'hdr']);

/** A shape's words: its paragraphs, one per line */
function textOf(body: El | null): string {
  return kids(body, 'a:p').map((p) => Array.from(p.childNodes)
    .map((n) => (n.nodeName === 'a:r' || n.nodeName === 'a:fld' ? all(n as El, 'a:t').map((t) => t.textContent ?? '').join('') : n.nodeName === 'a:br' ? '\n' : ''))
    .join('')).join('\n').replace(/[ \t ]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

export async function readPptx(data: ArrayBuffer | Uint8Array, parseXml: (xml: string) => Document): Promise<ImportedDeck> {
  // (not a zip at all: a renamed file, an old .ppt, a broken download)
  const zip = await JSZip.loadAsync(data).catch(() => { throw new Error('That isn’t a PowerPoint file (.pptx), or it’s damaged'); });
  const text = async (path: string): Promise<string | null> => {
    const f = zip.file(path);
    if (!f) return null;
    const s = await f.async('string');
    return s.length > MAX_XML ? null : s;
  };
  const xml = async (path: string): Promise<Document | null> => { const s = await text(path); return s ? parseXml(s) : null; };
  const relsCache = new Map<string, Map<string, { target: string; type: string }>>();
  const relsOf = async (path: string) => {
    const hit = relsCache.get(path);
    if (hit) return hit;
    const parts = path.split('/');
    const doc = await xml([...parts.slice(0, -1), '_rels', `${parts[parts.length - 1]}.rels`].join('/'));
    const out = new Map<string, { target: string; type: string }>();
    for (const r of all(doc, 'Relationship')) {
      const id = r.getAttribute('Id');
      const target = r.getAttribute('Target');
      if (id && target && r.getAttribute('TargetMode') !== 'External') out.set(id, { target: resolve(path, target), type: r.getAttribute('Type') ?? '' });
    }
    relsCache.set(path, out);
    return out;
  };
  const relOfType = async (path: string, type: string) => [...(await relsOf(path)).values()].find((r) => r.type.endsWith(`/${type}`))?.target ?? null;

  const pres = await xml('ppt/presentation.xml');
  if (!pres) throw new Error('That isn’t a PowerPoint file (.pptx)');
  const size = all(pres, 'p:sldSz')[0];
  const W = num(size?.getAttribute('cx')) || 12192000;
  const H = num(size?.getAttribute('cy')) || 6858000;
  const presRels = await relsOf('ppt/presentation.xml');
  const order = all(pres, 'p:sldId').map((s) => presRels.get(s.getAttribute('r:id') ?? '')?.target).filter((t): t is string => !!t);

  // A layout's (or master's) placeholders: where each kind is
  const phCache = new Map<string, Map<string, Box>>();
  const placeholders = async (path: string | null) => {
    if (!path) return new Map<string, Box>();
    const hit = phCache.get(path);
    if (hit) return hit;
    const out = new Map<string, Box>();
    const doc = await xml(path);
    for (const sp of [...all(doc, 'p:sp'), ...all(doc, 'p:pic')]) {
      const ph = placeholderOf(sp);
      const box = xfrmBox(kid(sp, 'p:spPr', 'a:xfrm'));
      if (!ph || !box) continue;
      if (ph.idx && !out.has(`idx:${ph.idx}`)) out.set(`idx:${ph.idx}`, box);
      const type = isTitle(ph.type) ? 'title' : ph.type;
      if (!out.has(`type:${type}`)) out.set(`type:${type}`, box);
    }
    phCache.set(path, out);
    return out;
  };
  const pct = (b: Box) => {
    const c = (v: number) => Math.round(Math.max(0, Math.min(100, v)) * 10) / 10;
    const x = c((b.x / W) * 100), y = c((b.y / H) * 100);
    return { x, y, w: Math.max(2, Math.min(100 - x, c((b.w / W) * 100))), h: Math.max(2, Math.min(100 - y, c((b.h / H) * 100))) };
  };

  const slides: ImportedSlide[] = [];
  let skipped = 0;
  for (const path of order) {
    if (slides.length >= PPTX_MAX_SLIDES) { skipped++; continue; }
    const doc = await xml(path);
    const root = doc?.documentElement;
    if (!root || root.getAttribute('show') === '0') { skipped++; continue; }   // (a hidden slide)
    const rels = await relsOf(path);
    const layout = await relOfType(path, 'slideLayout');
    const master = layout ? await relOfType(layout, 'slideMaster') : null;
    const [layoutPh, masterPh] = await Promise.all([placeholders(layout), placeholders(master)]);
    const phBox = (ph: { type: string; idx: string }) => {
      const type = isTitle(ph.type) ? 'title' : ph.type;
      return (ph.idx && layoutPh.get(`idx:${ph.idx}`)) || layoutPh.get(`type:${type}`) || masterPh.get(`type:${type}`) || null;
    };
    const slide: ImportedSlide = { texts: [], pictures: [], notes: '' };
    // the shapes, groups opened up (a group's children are placed in its own space: mapped onto the slide)
    type Map2 = (b: Box) => Box;
    const walk = (tree: El | null, map: Map2) => {
      for (const node of Array.from(tree?.childNodes ?? [])) {
        if (node.nodeType !== 1) continue;
        const el = node as El;
        const own = (b: Box | null) => (b ? map(b) : null);
        if (el.nodeName === 'p:sp') {
          const ph = placeholderOf(el);
          if (ph && SKIP_PLACEHOLDERS.has(ph.type)) continue;
          const words = textOf(kid(el, 'p:txBody')).slice(0, MAX_TEXT);
          if (!words) continue;
          const box = own(xfrmBox(kid(el, 'p:spPr', 'a:xfrm'))) ?? (ph ? phBox(ph) : null)
            ?? (ph && isTitle(ph.type) ? { x: W * 0.05, y: H * 0.04, w: W * 0.9, h: H * 0.16 } : { x: W * 0.05, y: H * 0.24, w: W * 0.9, h: H * 0.68 });
          slide.texts.push({ text: words, title: !!ph && isTitle(ph.type), ...pct(box) });
        } else if (el.nodeName === 'p:pic') {
          const embed = all(el, 'a:blip')[0]?.getAttribute('r:embed') ?? '';
          const target = rels.get(embed)?.target;
          const ph = placeholderOf(el);
          const box = own(xfrmBox(kid(el, 'p:spPr', 'a:xfrm'))) ?? (ph ? phBox(ph) : null);
          if (!target || !box) continue;
          const alt = (kid(el, 'p:nvPicPr', 'p:cNvPr')?.getAttribute('descr') ?? '').replace(/\s+/g, ' ').trim().slice(0, 300);
          slide.pictures.push({ path: target, alt, ...pct(box) });
        } else if (el.nodeName === 'p:graphicFrame') {
          // a table: its rows, cells apart (a chart or diagram inside isn't read)
          const rows = all(el, 'a:tr').map((tr) => kids(tr, 'a:tc').map((tc) => textOf(kid(tc, 'a:txBody')).replace(/\n/g, ' ')).filter(Boolean).join(' | ')).filter(Boolean);
          const box = own(xfrmBox(kid(el, 'p:xfrm')));
          if (rows.length && box) slide.texts.push({ text: rows.join('\n').slice(0, MAX_TEXT), title: false, ...pct(box) });
        } else if (el.nodeName === 'p:grpSp') {
          const g = kid(el, 'p:grpSpPr', 'a:xfrm');
          const off = xfrmBox(g);
          const chOff = kid(g, 'a:chOff');
          const chExt = kid(g, 'a:chExt');
          const cx = num(chOff?.getAttribute('x')), cy = num(chOff?.getAttribute('y')), cw = num(chExt?.getAttribute('cx')), ch = num(chExt?.getAttribute('cy'));
          const inner: Map2 = off && [cx, cy, cw, ch].every(Number.isFinite) && cw > 0 && ch > 0
            ? (b) => map({ x: off.x + ((b.x - cx) * off.w) / cw, y: off.y + ((b.y - cy) * off.h) / ch, w: (b.w * off.w) / cw, h: (b.h * off.h) / ch })
            : map;
          walk(el, inner);
        }
      }
    };
    walk(kid(root, 'p:cSld', 'p:spTree'), (b) => b);
    // the speaker notes: the notes page's body placeholder
    const notesPath = [...rels.values()].find((r) => r.type.endsWith('/notesSlide'))?.target;
    const notes = notesPath ? await xml(notesPath) : null;
    slide.notes = all(notes, 'p:sp').filter((sp) => placeholderOf(sp)?.type === 'body').map((sp) => textOf(kid(sp, 'p:txBody'))).join('\n').slice(0, MAX_NOTES).trim();
    if (slide.texts.length || slide.pictures.length || slide.notes) slides.push(slide);
    else skipped++;
  }
  if (!slides.length) throw new Error('No slides with words or pictures were found in that file');

  // The lesson's name: the file's own title, else its first slide's
  const core = await xml('docProps/core.xml');
  const title = (all(core, 'dc:title')[0]?.textContent ?? '').trim() || slides[0].texts.find((t) => t.title)?.text.split('\n')[0] || '';
  return {
    title: title.replace(/\s+/g, ' ').slice(0, 120),
    slides,
    skipped,
    picture: async (path) => {
      const f = zip.file(path);
      return f ? f.async('uint8array') : null;
    },
  };
}
