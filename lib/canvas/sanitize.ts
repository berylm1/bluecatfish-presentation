import type { ActivityElement, ChartElement, CheckedClaim, Deck, DeckChecks, DiagramElement, ImageElement, Slide, SlideElement, TextElement, TextStyle } from './types';
import { sanitizeProfile } from './profile';
import { cleanUiText } from '@/lib/uiText';
import { questionKey } from './askedQuestions';

// Cleans a deck that came from the editor (or an AI) before it's stored:
// known fields only, numbers kept on the slide, strings capped, and only
// web or site-relative image addresses. Throws on anything unusable.

const STYLES: TextStyle[] = ['title', 'body', 'caption', 'bigNumber'];
const MAX_SLIDES = 200;
const MAX_ELEMENTS = 60;
const DIAGRAMS = ['steps', 'cycle', 'timeline', 'compare', 'sizes', 'numberline', 'fraction', 'graph', 'worked', 'area', 'clock', 'money', 'shape', 'table'];
const ACTIVITIES = ['sort', 'order', 'cards', 'hotspots', 'slider', 'answer', 'blank', 'match'];

const str = (v: unknown, max: number): string | undefined =>
  typeof v === 'string' && v.trim() ? v.slice(0, max) : undefined;
/** As str, but a cut ends at a whole word, with "…" (a hands-on card that said "rain, snow, sle"). Already short enough: as it is */
export const shortText = (v: unknown, max: number): string | undefined => {
  const t = str(v, Infinity);
  if (!t || t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const at = cut.lastIndexOf(' ');
  return `${(at > max * 0.5 ? cut.slice(0, at) : cut).replace(/[\s,;:.\-–—]+$/, '')}…`;
};
const num = (v: unknown, min: number, max: number, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v * 100) / 100)) : fallback;
const bool = (v: unknown): true | undefined => (v === true ? true : undefined);
const color = (v: unknown): string | undefined =>
  typeof v === 'string' && /^#[0-9a-f]{3,8}$|^rgba?\([\d\s.,%]+\)$/i.test(v.trim()) ? v.trim() : undefined;
export const safeUrl = (v: unknown): string | undefined =>
  typeof v === 'string' && (/^https:\/\/[^\s"'<>]+$/i.test(v) || /^\/[^/\s"'<>][^\s"'<>]*$/.test(v)) ? v.slice(0, 2000) : undefined;
const tag = (v: unknown): string | undefined => (typeof v === 'string' && /^[a-z0-9]{1,16}$/.test(v) ? v : undefined);
const id = (v: unknown, fallback: string): string =>
  typeof v === 'string' && /^[\w-]{1,64}$/.test(v) ? v : fallback;

// A box's own colours (charts, diagrams, hands-on): up to 8, each "#rrggbb" or "" (the usual one)
const colors = (v: unknown): string[] | undefined => {
  if (!Array.isArray(v)) return undefined;
  const out = v.slice(0, 8).map((c) => (typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : ''));
  while (out.length && !out[out.length - 1]) out.pop();
  return out.length ? out : undefined;
};

function element(raw: any, fallbackId: string): SlideElement | null {
  if (!raw || typeof raw !== 'object') return null;
  const w = num(raw.w, 1, 100, 30);
  const h = num(raw.h, 1, 100, 15);
  const base = {
    id: id(raw.id, fallbackId),
    x: num(raw.x, 0, 100 - w, 0),
    y: num(raw.y, 0, 100 - h, 0),
    w,
    h,
    z: typeof raw.z === 'number' ? num(raw.z, -10, 100, 1) : undefined,
    silent: bool(raw.silent),
    queue: typeof raw.queue === 'number' ? num(raw.queue, 1, 999, 1) : undefined,
    say: str(raw.say, 4000),
    sayByAI: bool(raw.sayByAI),
    plain: str(raw.plain, 2000),
    plainByAI: bool(raw.plainByAI),
    audioUrl: safeUrl(raw.audioUrl),
    plainAudioUrl: safeUrl(raw.plainAudioUrl),
    sayFrom: tag(raw.sayFrom),
    plainFrom: tag(raw.plainFrom),
    audioFor: tag(raw.audioFor),
    plainAudioFor: tag(raw.plainAudioFor),
    pointers: Array.isArray(raw.pointers)
      ? raw.pointers.slice(0, 3).map((p: any) => ({ x: num(p?.x, 0, 100, 50), y: num(p?.y, 0, 100, 50), word: str(p?.word, 60) ?? '',
        ...(Array.isArray(p?.path) && p.path.length > 1 ? { path: p.path.slice(0, 24).map((q: any) => ({ x: num(q?.x, 0, 100, 50), y: num(q?.y, 0, 100, 50) })) } : {}) })).filter((p: { word: string }) => p.word)
      : undefined,
    pointersByAI: bool(raw.pointersByAI),
    pointersFrom: tag(raw.pointersFrom),
  };
  if (raw.type === 'text') {
    const el: TextElement = {
      ...base,
      type: 'text',
      text: typeof raw.text === 'string' ? raw.text.slice(0, 2000) : '',
      style: STYLES.includes(raw.style) ? raw.style : 'body',
      color: color(raw.color),
      bold: bool(raw.bold),
      align: ['left', 'center', 'right'].includes(raw.align) ? raw.align : undefined,
    };
    return el;
  }
  if (raw.type === 'chart') {
    const bars = (Array.isArray(raw.bars) ? raw.bars : []).slice(0, 6)
      .map((b: any) => ({ label: str(b?.label, 30) ?? '', value: num(b?.value, 0, 1e9, 0), color: color(b?.color) }))
      .filter((b: { label: string }) => b.label);
    if (!bars.length) return null;
    const kind = raw.kind === 'line' || raw.kind === 'pie' ? raw.kind : undefined;
    const el: ChartElement = { ...base, type: 'chart', kind, bars, unit: str(raw.unit, 12), alt: str(raw.alt, 2000), colors: colors(raw.colors) };
    return el;
  }
  if (raw.type === 'diagram') {
    const kind = DIAGRAMS.includes(raw.kind) ? raw.kind : 'steps';
    // (a number line and a graph can go below zero; a point with nothing written by it is named by its numbers)
    const signed = kind === 'numberline' || kind === 'graph';
    const items = (Array.isArray(raw.items) ? raw.items : []).slice(0, kind === 'graph' ? 12 : 8)
      .map((it: any) => {
        const value = typeof it?.value === 'number' ? num(it.value, signed ? -1e6 : 0, signed ? 1e6 : 1e9, 0) : undefined;
        const x = kind === 'graph' && typeof it?.x === 'number' ? num(it.x, -1e6, 1e6, 0) : undefined;
        const label = str(it?.label, kind === 'worked' ? 70 : kind === 'table' ? 90 : 40)
          ?? (kind === 'graph' && x !== undefined && value !== undefined ? `(${x}, ${value})` : kind === 'numberline' && value !== undefined ? String(value) : '');
        return { label, detail: str(it?.detail, 80), value, ...(x !== undefined ? { x } : {}), ...(kind === 'graph' && str(it?.line, 24) ? { line: str(it.line, 24) } : {}), color: color(it?.color) };
      })
      .filter((it: { label: string; value?: number; x?: number }) => it.label && (kind !== 'graph' || (it.x !== undefined && it.value !== undefined)) && (kind !== 'numberline' || it.value !== undefined));
    if (!items.length) return null;
    const cols = Array.isArray(raw.columns) ? raw.columns.map((c: unknown) => str(c, 30) ?? '') : null;
    const el: DiagramElement = {
      ...base, type: 'diagram', kind, items, unit: str(raw.unit, 12), alt: str(raw.alt, 2000), colors: colors(raw.colors),
      columns: cols && cols.length >= 2 && (cols[0] || cols[1]) ? [cols[0], cols[1]] : undefined,
      ...(kind === 'numberline' ? {
        from: typeof raw.from === 'number' ? num(raw.from, -1e6, 1e6, 0) : undefined,
        to: typeof raw.to === 'number' ? num(raw.to, -1e6, 1e6, 1) : undefined,
        parts: typeof raw.parts === 'number' ? num(Math.round(raw.parts), 1, 20, 1) : undefined,
      } : {}),
      ...(kind === 'graph' && raw.connect === true ? { connect: true } : {}),
      // (an area model: rows, columns, how many squares are shaded)
      ...(kind === 'area' ? {
        from: num(Math.round(typeof raw.from === 'number' ? raw.from : 3), 1, 30, 3),
        to: num(Math.round(typeof raw.to === 'number' ? raw.to : 4), 1, 30, 4),
        parts: typeof raw.parts === 'number' ? num(Math.round(raw.parts), 0, 900, 0) : undefined,
      } : {}),
    };
    return el;
  }
  if (raw.type === 'activity') {
    const kind = ACTIVITIES.includes(raw.kind) ? raw.kind : null;
    if (!kind) return null;
    // (a sort's groups; a fill-in-the-blank's word bank: up to 8 words)
    const groups = (Array.isArray(raw.groups) ? raw.groups : []).slice(0, raw.kind === 'blank' ? 8 : 4).map((g: unknown) => str(g, 30) ?? '').filter(Boolean);
    const items = (Array.isArray(raw.items) ? raw.items : []).slice(0, 8)
      .map((it: any) => ({
        // (a typed-answer question can be longer; so can a flip card's front, a question: was cut at 60, mid-word)
        text: shortText(it?.text, kind === 'answer' || kind === 'blank' ? 140 : kind === 'cards' ? 110 : 60) ?? '', back: str(it?.back, 160),
        group: typeof it?.group === 'number' ? num(Math.round(it.group), 0, Math.max(0, groups.length - 1), 0) : undefined,
        x: typeof it?.x === 'number' ? num(it.x, 0, 100, 50) : undefined,
        y: typeof it?.y === 'number' ? num(it.y, 0, 100, 50) : undefined,
      }))
      .filter((it: { text: string }) => it.text);
    const sl = raw.slider;
    const slider = kind === 'slider' && sl && typeof sl === 'object' ? (() => {
      const min = num(sl.min, -1e6, 1e6, 0), max = Math.max(min + 1e-6, num(sl.max, -1e6, 1e6, 10));
      const stops = (Array.isArray(sl.stops) ? sl.stops : []).slice(0, 8)
        .map((st: any) => ({ at: num(st?.at, min, max, min), text: str(st?.text, 120) ?? '', scale: typeof st?.scale === 'number' ? num(st.scale, 0.1, 3, 1) : undefined }))
        .filter((st: { text: string }) => st.text)
        .sort((a: { at: number }, b: { at: number }) => a.at - b.at);
      return { label: str(sl.label, 40) ?? '', min, max, step: typeof sl.step === 'number' ? num(sl.step, 1e-6, 1e6, 1) : undefined, unit: str(sl.unit, 12), stops };
    })() : undefined;
    // Kept even half made (the editor saves work in progress); the lesson skips one that isn't ready (activityReady)
    const el: ActivityElement = {
      ...base, type: 'activity', kind, prompt: str(raw.prompt, 120), alt: str(raw.alt, 2000), colors: colors(raw.colors),
      groups: kind === 'sort' || (kind === 'blank' && groups.length) ? groups : undefined, items: kind === 'slider' ? undefined : items,
      src: safeUrl(raw.src), slider,
      answerCheck: raw.answerCheck && typeof raw.answerCheck === 'object' && tag(raw.answerCheck.from) ? {
        from: raw.answerCheck.from, ok: raw.answerCheck.ok === true,
        notes: (Array.isArray(raw.answerCheck.notes) ? raw.answerCheck.notes : []).slice(0, 10).map((x: unknown) => str(x, 300)).filter(Boolean) as string[],
        fixed: (Array.isArray(raw.answerCheck.fixed) ? raw.answerCheck.fixed : []).slice(0, 10).map((x: unknown) => str(x, 300)).filter(Boolean) as string[],
        byPerson: bool(raw.answerCheck.byPerson),
        fixesSeen: bool(raw.answerCheck.fixesSeen),
        suggested: (() => {
          const sg = raw.answerCheck.suggested;
          if (!sg || typeof sg !== 'object') return undefined;
          // the suggested key is cleaned exactly like the box's own
          const clean = element({ ...raw, answerCheck: undefined, items: sg.items, slider: sg.slider }, fallbackId) as ActivityElement | null;
          const list = (v: unknown) => (Array.isArray(v) ? v : []).slice(0, 10).map((x: unknown) => str(x, 300)).filter(Boolean) as string[];
          return clean ? { items: clean.items, slider: clean.slider, notes: list(sg.notes), says: list(sg.says) } : undefined;
        })(),
      } : undefined,
      keyByPerson: bool(raw.keyByPerson),
    };
    return el;
  }
  if (raw.type === 'image') {
    const src = safeUrl(raw.src);
    if (!src) return null;
    const el: ImageElement = {
      ...base,
      type: 'image',
      src,
      alt: str(raw.alt, 2000),
      fit: raw.fit === 'cover' ? 'cover' : 'contain',
      ...(typeof raw.zoom === 'number' && raw.zoom > 1.01 ? { zoom: num(raw.zoom, 1, 4, 1) } : {}),
      ...(raw.focus && typeof raw.focus === 'object' && typeof raw.focus.x === 'number' && typeof raw.focus.y === 'number' && (Math.abs(raw.focus.x - 50) > 0.5 || Math.abs(raw.focus.y - 50) > 0.5)
        ? { focus: { x: num(raw.focus.x, 0, 100, 50), y: num(raw.focus.y, 0, 100, 50) } } : {}),
      caption: str(raw.caption, 120),
      captionByAI: bool(raw.captionByAI),
      captionFrom: tag(raw.captionFrom),
      captionOff: bool(raw.captionOff),
      credit: str(raw.credit, 200),
      creditUrl: typeof raw.creditUrl === 'string' && /^https:\/\//.test(raw.creditUrl) ? safeUrl(raw.creditUrl) : undefined,
    };
    return el;
  }
  return null;
}

function slide(raw: any, i: number): Slide {
  const elements = (Array.isArray(raw?.elements) ? raw.elements : [])
    .slice(0, MAX_ELEMENTS)
    .map((e: unknown, j: number) => element(e, `e${i}-${j}`))
    .filter(Boolean) as SlideElement[];
  // Element ids must be unique on a slide (highlight and editor selection use them)
  const seen = new Set<string>();
  for (const [j, e] of elements.entries()) {
    if (seen.has(e.id)) e.id = `${e.id}-${j}`;
    seen.add(e.id);
  }
  const bg = raw?.background ?? {};
  const background = { color: color(bg.color), image: safeUrl(bg.image) };
  // The helper version: same element rules, its own unique ids
  let helper: Slide['helper'];
  if (raw?.helper && typeof raw.helper === 'object') {
    const hel = (Array.isArray(raw.helper.elements) ? raw.helper.elements : [])
      .slice(0, MAX_ELEMENTS)
      .map((e: unknown, j: number) => element(e, `h${i}-${j}`))
      .filter(Boolean) as SlideElement[];
    const hseen = new Set<string>();
    for (const [j, e] of hel.entries()) {
      if (hseen.has(e.id)) e.id = `${e.id}-h${j}`;
      hseen.add(e.id);
    }
    helper = { elements: hel, byAI: bool(raw.helper.byAI), from: tag(raw.helper.from), off: bool(raw.helper.off) };
  }
  return {
    id: id(raw?.id, `s${i}`),
    topic: str(raw?.topic, 200),
    topicByAI: bool(raw?.topicByAI),
    topicFrom: tag(raw?.topicFrom),
    background: background.color || background.image ? background : undefined,
    elements,
    helper,
    intro: raw?.intro && typeof raw.intro === 'object' && (str(raw.intro.say, 1000) || raw.intro.off === true) ? {
      say: str(raw.intro.say, 1000), sayByAI: bool(raw.intro.sayByAI), sayFrom: tag(raw.intro.sayFrom),
      audioUrl: safeUrl(raw.intro.audioUrl), audioFor: tag(raw.intro.audioFor), off: bool(raw.intro.off),
    } : undefined,
    guess: raw?.guess && typeof raw.guess === 'object' && (str(raw.guess.ask, 240) || raw.guess.off === true || raw.guess.byAI === true) ? {
      ask: str(raw.guess.ask, 240), answer: str(raw.guess.answer, 80),
      others: Array.isArray(raw.guess.others) ? raw.guess.others.map((o: unknown) => str(o, 80)).filter((o: string | undefined): o is string => !!o).slice(0, 3) : undefined,
      slide: id(raw.guess.slide, '') || undefined, box: id(raw.guess.box, '') || undefined, byAI: bool(raw.guess.byAI), from: tag(raw.guess.from), off: bool(raw.guess.off),
    } : undefined,
  };
}

/** The editor's remembered checks (DeckChecks): known fields only, capped. */
function checks(raw: any): DeckChecks | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const tags = (v: unknown, max: number) => (Array.isArray(v) ? [...new Set(v.filter((t): t is string => tag(t) !== undefined))].slice(-max) : undefined);
  let facts: DeckChecks['facts'];
  if (raw.facts && typeof raw.facts === 'object') {
    facts = {};
    for (const [slideId, f] of Object.entries(raw.facts).slice(0, MAX_SLIDES) as [string, any][]) {
      if (!/^[\w-]{1,64}$/.test(slideId) || !f || typeof f !== 'object' || !tag(f.from)) continue;
      const claims: CheckedClaim[] = (Array.isArray(f.claims) ? f.claims : []).slice(0, 20).flatMap((c: any) => {
        const claim = str(c?.claim, 200);
        if (!claim) return [];
        const verdict = c.verdict === 'supported' || c.verdict === 'contradicted' ? c.verdict : 'unsupported';
        const rw = c.rewrite && typeof c.rewrite === 'object' && typeof c.rewrite.beforeSay === 'string' ? {
          say: str(c.rewrite.say, 4000), text: str(c.rewrite.text, 2000), beforeSay: c.rewrite.beforeSay.slice(0, 4000), beforeText: str(c.rewrite.beforeText, 2000),
        } : undefined;
        return [{
          claim, verdict, elId: str(c.elId, 64),
          sources: (Array.isArray(c.sources) ? c.sources : []).slice(0, 5).map((x: any) => ({ source: str(x?.source, 200) ?? 'knowledge base', quote: str(x?.quote, 200) ?? '' })),
          fix: str(c.fix, 300), rewrite: rw && (rw.say || rw.text) ? rw : undefined,
        }];
      });
      facts[slideId] = { from: f.from, at: str(f.at, 40) ?? '', excerpts: num(f.excerpts, 0, 100, 0), claims };
    }
  }
  const repeats = raw.repeats && typeof raw.repeats === 'object' && tag(raw.repeats.from)
    ? { from: raw.repeats.from, at: str(raw.repeats.at, 40) ?? '', found: num(raw.repeats.found, 0, 1000, 0),
      ...(raw.repeats.slides && typeof raw.repeats.slides === 'object'
        ? { slides: Object.fromEntries(Object.entries(raw.repeats.slides).filter(([k, v]) => /^[\w-]{1,64}$/.test(k) && tag(v)).slice(0, MAX_SLIDES)) as Record<string, string> } : {}) } : undefined;
  // the story-order suggestions: moves of slide ids (checked again against the deck when made)
  const o = raw.order;
  const ids = (v: unknown, max: number) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && /^[\w~-]{1,64}$/.test(x)).slice(0, max) : []);
  const order = o && typeof o === 'object' && tag(o.from) ? {
    from: o.from as string,
    at: str(o.at, 40) ?? '',
    why: str(o.why, 300),
    moves: (Array.isArray(o.moves) ? o.moves : []).slice(0, 30).flatMap((m: any) => {
      const list = ids(m?.ids, 60);
      const after = m?.after === null ? null : ids([m?.after], 1)[0];
      if (!list.length || after === undefined) return [];
      return [{ ids: list, after, label: str(m?.label, 200) ?? 'Move slides', topic: bool(m?.topic), reword: ids(m?.reword, 60) }];
    }),
  } : undefined;
  // the picture check: per slide, what it looked at and the layout with the pictures (elements cleaned like a slide's)
  let pictures: DeckChecks['pictures'];
  if (raw.pictures && typeof raw.pictures === 'object') {
    pictures = {};
    for (const [slideId, c] of Object.entries(raw.pictures).slice(0, MAX_SLIDES) as [string, any][]) {
      if (!/^[\w-]{1,64}$/.test(slideId) || !c || typeof c !== 'object' || !tag(c.from)) continue;
      const i = c.idea;
      const els = i && Array.isArray(i.elements) ? i.elements.slice(0, MAX_ELEMENTS).map((e: any, n: number) => element(e, `${slideId}-p${n}`)).filter(Boolean) as SlideElement[] : [];
      const pics = i && Array.isArray(i.pictures) ? i.pictures.slice(0, 5).flatMap((x: any) => { const src = safeUrl(x?.src); return src ? [{ src, alt: str(x?.alt, 300) ?? '', why: str(x?.why, 200) ?? '' }] : []; }) : [];
      pictures[slideId] = { from: c.from, at: str(c.at, 40) ?? '', idea: els.length && pics.length ? { pictures: pics, elements: els } : null, note: str(c.note, 600) };
    }
  }
  const out: DeckChecks = { facts, factsOk: tags(raw.factsOk, 500), repeats, repeatSkips: tags(raw.repeatSkips, 500), order, orderSkips: tags(raw.orderSkips, 200), pictures, pictureSkips: tags(raw.pictureSkips, 300) };
  return out.facts || out.factsOk?.length || out.repeats || out.repeatSkips?.length || out.order || out.orderSkips?.length || out.pictures || out.pictureSkips?.length ? out : undefined;
}

/** The quiz pool: known fields only, capped; a question needs 2 to 4 different choices and a right one. */
export function quiz(raw: any): Deck['quiz'] {
  if (!raw || typeof raw !== 'object' || !tag(raw.from)) return undefined;
  const questions = (Array.isArray(raw.questions) ? raw.questions : []).slice(0, 12).flatMap((q: any) => {
    const text = str(q?.q, 200);
    const choices = (Array.isArray(q?.choices) ? q.choices : []).slice(0, 4).map((c: unknown) => str(c, 100) ?? '');
    const answer = typeof q?.answer === 'number' ? Math.round(q.answer) : -1;
    const distinct = new Set(choices.map((c: string) => c.trim().toLowerCase())).size === choices.length;
    if (!text || choices.length < 2 || choices.some((c: string) => !c) || !distinct || answer < 0 || answer >= choices.length) return [];
    return [{ q: text, choices, answer, why: str(q?.why, 240) }];
  });
  return { questions, from: raw.from, off: bool(raw.off) };
}

/** The question bank: known fields only, capped; each question needs words, a known asker and an answer slide. */
export function bank(raw: any): Deck['bank'] {
  if (!raw || typeof raw !== 'object') return undefined;
  const ASKERS = ['maya', 'finn', 'leo'];
  const seen = new Set<string>();
  const questions = (Array.isArray(raw.questions) ? raw.questions : []).slice(0, 80).flatMap((q: any, i: number) => {
    const text = str(q?.q, 200);
    const topic = str(q?.topic, 80);
    if (!text || !topic || !q?.slide || typeof q.slide !== 'object') return [];
    let qid = id(q?.id, `bq${i}`);
    if (seen.has(qid)) qid = `${qid}-${i}`;
    seen.add(qid);
    const answer = slide({ ...q.slide, id: id(q.slide.id, `${qid}-s`) }, i);
    // (anchor: the slide it's asked on. Was: dropped here, so every save in the editor lost each question's slide,
    // the one picked in the Questions panel too)
    const anchor = typeof q?.anchor === 'string' && /^[\w-]{1,64}$/.test(q.anchor) ? q.anchor : undefined;
    return [{ id: qid, topic, q: text, asker: ASKERS.includes(q?.asker) ? q.asker : 'maya', slide: answer, byAI: bool(q?.byAI), ...(anchor ? { anchor } : {}) }];
  });
  const from: Record<string, string> = {};
  if (raw.from && typeof raw.from === 'object') {
    for (const [k, v] of Object.entries(raw.from).slice(0, 40)) { const t = str(k, 80); if (t && tag(v)) from[t] = v as string; }
  }
  return { questions, from, off: bool(raw.off) };
}

/** The concept map: known fields only, capped; an idea needs a name and a slide, and builds only on ideas that exist. */
export function concepts(raw: any): Deck['concepts'] {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.ideas)) return undefined;
  const seen = new Set<string>();
  const ideas = raw.ideas.slice(0, 60).flatMap((c: any, i: number) => {
    const name = str(c?.name, 80);
    const at = typeof c?.slide === 'string' && /^[\w-]{1,64}$/.test(c.slide) ? c.slide : null;
    if (!name || !at) return [];
    let cid = id(c?.id, `c${i}`);
    if (seen.has(cid)) cid = `${cid}-${i}`;
    seen.add(cid);
    return [{ id: cid, name, means: str(c?.means, 240) ?? '', slide: at, needs: (Array.isArray(c?.needs) ? c.needs : []).filter((n: unknown): n is string => typeof n === 'string' && /^[\w-]{1,64}$/.test(n)).slice(0, 12) as string[], byAI: bool(c?.byAI) }];
  });
  for (const c of ideas) c.needs = [...new Set<string>(c.needs)].filter((n) => n !== c.id && seen.has(n));
  const map = (m: any): Record<string, string> => {
    const out: Record<string, string> = {};
    if (m && typeof m === 'object') for (const [k, v] of Object.entries(m).slice(0, 200)) if (/^[\w-]{1,64}$/.test(k) && typeof v === 'string' && seen.has(v)) out[k] = v;
    return out;
  };
  const quiz = map(raw.quiz);
  return { ideas, questions: map(raw.questions), quiz: Object.keys(quiz).length ? quiz : undefined, at: str(raw.at, 40), off: bool(raw.off) };
}

export function sanitizeDeck(raw: any, lessonId: string, source: Deck['source']): Deck {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.slides)) throw new Error('Not a deck: missing slides');
  if (raw.slides.length > MAX_SLIDES) throw new Error(`Too many slides (max ${MAX_SLIDES})`);
  const slides = raw.slides.map(slide);
  const seen = new Set<string>();
  for (const [i, s] of slides.entries()) {
    if (seen.has(s.id)) s.id = `${s.id}-${i}`;
    seen.add(s.id);
  }
  return {
    lessonId,
    title: str(raw.title, 200) ?? lessonId,
    slides,
    recap: str(raw.recap, 4000),
    recapByAI: bool(raw.recapByAI),
    quiz: quiz(raw.quiz),
    bank: bank(raw.bank),
    concepts: concepts(raw.concepts),
    checks: checks(raw.checks),
    editRev: typeof raw.editRev === 'string' && /^[a-z0-9]{1,24}$/.test(raw.editRev) ? raw.editRev : undefined,
    basedOn: typeof raw.basedOn === 'string' && /^(bluecatfish_|canvas_ai:)[\w:.-]{1,120}$/.test(raw.basedOn) ? raw.basedOn : undefined,
    profile: sanitizeProfile(raw.profile),
    // (the cover: a slide like the others, always with the id "cover", no helper)
    cover: raw.cover && typeof raw.cover === 'object' && Array.isArray(raw.cover.elements)
      ? { ...slide(raw.cover, 9999), id: 'cover', helper: undefined, topic: undefined } : undefined,
    closed: raw.closed === true ? true : undefined,
    questionsHandled: Array.isArray(raw.questionsHandled)
      ? [...new Set((raw.questionsHandled as unknown[]).filter((q): q is string => typeof q === 'string').map(questionKey).filter((q) => q.length >= 3))].slice(-1000)
      : undefined,
    ui: raw.ui && typeof raw.ui === 'object' && typeof raw.ui.language === 'string' && tag(raw.ui.from)
      ? { language: raw.ui.language.slice(0, 40), from: raw.ui.from, text: cleanUiText(raw.ui.text) } : undefined,
    source,
  };
}

/** Undefined fields out, so stored JSON stays small and diffs stay readable. */
export function compact<T>(value: T): T {
  return JSON.parse(JSON.stringify(value));
}
