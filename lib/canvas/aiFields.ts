import type { ActivityElement, BankQuestion, Deck, DeckConcepts, OrderMove, PictureIdea, Pointer, QuizQuestion, Slide, SlideElement, SlideGuess, SlideHelper } from './types';
import { activityReady, shownWords, spokenText } from './queue';
import { introBasis, introText, startsTopic } from './intro';
import { guessBasis, needsGuess } from './guess';
import { voiceFor } from '@/lib/voice';
import { currentProfile } from './lessonContext';
import { isEnglish, uiStringsKey, type UiText } from '@/lib/uiText';

// Save-time AI (step 4): what still needs writing or recording, and how the
// results are applied. Shared by the server (which does the work) and the
// editor (which shows the results), so both decide "is this still current?"
// the same way.
//
// Each AI-made field remembers a fingerprint of what it was made from:
//   sayFrom        — the shown text / image description the spoken words were written from
//   plainFrom      — the spoken words the plain version was written from
//   audioFor       — the exact words + voice the clip says
//   plainAudioFor  — same, for the plain clip
//   topicFrom      — the slide text the topic name was chosen from
// When the source changes, the AI version is out of date and is redone on the
// next save. Anything a person typed is never overwritten.

/** Short, stable fingerprint of a string (cyrb53). */
export function fingerprint(text: string): string {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/** What the spoken words are written from: the box's text, or the image's description. */
export function sayBasis(el: SlideElement): string {
  // was: text or alt only (a chart, diagram or hands-on box without a description had nothing to write from)
  return shownWords(el).trim();
}

export function plainText(el: SlideElement): string {
  return el.plain?.trim() || '';
}

/** Fingerprint of a clip: the words plus the voice that says them. */
export function audioKey(text: string, simple: boolean): string {
  // (the voice of the lesson being worked on, lib/canvas/lessonContext.ts: the blue catfish lesson's is as it always was)
  const v = voiceFor(currentProfile());
  return fingerprint(`${v.voice}|${simple ? v.simple : v.instructions}|${text}`);
}

export function slideBasis(slide: Slide): string {
  return slide.elements.map((e) => sayBasis(e) || e.say || '').filter(Boolean).join(' | ');
}

/* ------------------------------------------------------ what's needed */

export const speaksAtAll = (el: SlideElement) => !el.silent;

export function needsSay(el: SlideElement): boolean {
  if (!speaksAtAll(el)) return false;
  const basis = sayBasis(el);
  if (!basis) return false;                                  // nothing to write from (image without a description)
  if (!el.say?.trim()) return true;                          // blank: the AI writes it
  return !!el.sayByAI && el.sayFrom !== fingerprint(basis);  // AI-written from text that has since changed
}

export function needsPlain(el: SlideElement): boolean {
  if (!speaksAtAll(el)) return false;
  const spoken = spokenText(el);
  if (!spoken) return false;
  if (!plainText(el)) return true;
  return !!el.plainByAI && el.plainFrom !== fingerprint(spoken);
}

/** This Supabase project's id (from its address), to tell our own stored files from another project's */
// (only for an address on supabase.co: with a custom domain every link would look like another project's)
const OUR_PROJECT = (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || '').match(/^https:\/\/([a-z0-9]+)\.supabase\.co/i)?.[1] ?? '';

/**
 * Is a stored file's link one this lesson can still use? Yes, unless it points at another Supabase project:
 * the first one was deleted (Oct 25, 2026) and its recordings and pictures with it. Those count as missing, so
 * a save makes the recordings again (and the lesson says the words live meanwhile). Links elsewhere: yes.
 */
export function storedHere(url: string | undefined): boolean {
  if (!url) return false;
  const m = url.match(/^https:\/\/([a-z0-9]+)\.supabase\.co\//i);
  return !m || !OUR_PROJECT || m[1].toLowerCase() === OUR_PROJECT.toLowerCase();
}

export function needsAudio(el: SlideElement): boolean {
  const spoken = spokenText(el);
  return speaksAtAll(el) && !!spoken && (el.audioFor !== audioKey(spoken, false) || !storedHere(el.audioUrl));
}

export function needsPlainAudio(el: SlideElement): boolean {
  const plain = plainText(el);
  return speaksAtAll(el) && !!plain && (el.plainAudioFor !== audioKey(plain, true) || !storedHere(el.plainAudioUrl));
}

/**
 * Does the slide need its helper drafted (or redrafted)? Yes when it has
 * none, or the AI drafted it from a version of the slide that has since
 * changed. Never when a person edited it or turned it off.
 */
export function needsHelper(slide: Slide): boolean {
  const h = slide.helper;
  if (h?.off) return false;
  if (!slide.elements.some(speaksAtAll)) return false;   // nothing taught here (a title card): no helper
  if (slide.elements.some((e) => e.type === 'activity')) return false;   // a hands-on slide is already the other way to see it
  if (!h) return true;
  // (empty: drafted again, unless the AI already tried this version of the slide and found nothing worth showing)
  if (!h.elements.length) return !(h.byAI && h.from === fingerprint(slideBasis(slide)));
  // an AI draft that is only a title (nothing to read or hear: useless in the lesson): drafted again
  if (h.byAI && !helperUseful(h.elements)) return true;
  // an AI draft with nothing to say (only silent boxes): drafted again (it sat silent in the lesson)
  // (only while it has a box that could speak, so it isn't drafted again and again)
  if (h.byAI && !h.elements.some((e) => speaksAtAll(e) && (e.say?.trim() || sayBasis(e)))
    && h.elements.some((e) => (e.type === 'text' && e.style !== 'title') || (e.type === 'image' && !!e.alt))) return true;
  return !!h.byAI && h.from !== fingerprint(slideBasis(slide));
}

/** A helper worth showing: something besides a title (a text box, a picture, a chart…), not only a heading */
export function helperUseful(elements: SlideElement[]): boolean {
  return elements.some((e) => !(e.type === 'text' && (e.style === 'title' || !e.text.trim())));
}

/** The helper's elements (empty when there's none). */
export const helperElements = (slide: Slide): SlideElement[] => slide.helper?.elements ?? [];

/** What laser marks are placed for: the picture and the words said about it. */
export const pointersBasis = (el: SlideElement) => (el.type === 'image' ? `${el.src}|${spokenText(el)}` : '');

/**
 * Should the AI place laser marks on this picture? Only a speaking picture
 * the model can see (a web address), never over a person's marks (an empty
 * list included: they chose none), and again when the picture or words change.
 */
export function needsPointers(el: SlideElement): boolean {
  if (el.type !== 'image' || !speaksAtAll(el) || !/^https:\/\//.test(el.src) || !spokenText(el)) return false;
  if (el.pointers === undefined) return true;
  return !!el.pointersByAI && el.pointersFrom !== fingerprint(pointersBasis(el));
}

/**
 * Is there room for the AI to caption this picture? Not a background picture
 * (behind everything: AI decks give those a description too), not a small one
 * (the caption would cover it), and not where text sits over its bottom edge,
 * where the caption goes. A person can still type one anywhere.
 */
export function captionFits(el: SlideElement, slide?: Slide): boolean {
  if (el.type !== 'image' || (el.z ?? 1) <= 0 || el.w < 18 || el.h < 22) return false;
  const strip = { x: el.x + el.w * 0.03, y: el.y + el.h * 0.82, w: el.w * 0.94, h: el.h * 0.18 };
  return !(slide?.elements ?? []).some((o) => o.id !== el.id && o.type === 'text'
    && Math.min(o.x + o.w, strip.x + strip.w) - Math.max(o.x, strip.x) > 0.5
    && Math.min(o.y + o.h, strip.y + strip.h) - Math.max(o.y, strip.y) > 0.5);
}

/** A picture's caption: written from its description, never over a person's (or when turned off). */
export function needsCaption(el: SlideElement, slide?: Slide): boolean {
  if (el.type !== 'image' || el.captionOff) return false;
  if (!el.caption?.trim() && !captionFits(el, slide)) return false;
  const basis = el.alt?.trim();
  if (!basis) return false;
  if (!el.caption?.trim()) return true;
  return !!el.captionByAI && el.captionFrom !== fingerprint(basis);
}

/** Does the first slide of a topic need its intro written (or rewritten, when the AI wrote it for another topic name)? */
export function needsIntro(slides: Slide[], i: number): boolean {
  const s = slides[i];
  if (!s || s.intro?.off || !startsTopic(slides, i) || !introBasis(s)) return false;
  if (!introText(s)) return true;
  return !!s.intro?.sayByAI && s.intro.sayFrom !== fingerprint(introBasis(s));
}

export function needsIntroAudio(slides: Slide[], i: number): boolean {
  const s = slides[i];
  const text = s ? introText(s) : '';
  return !!text && !s.intro?.off && startsTopic(slides, i) && (s.intro?.audioFor !== audioKey(text, false) || !storedHere(s.intro?.audioUrl));
}

/** What a hands-on box's answer check looked at: its task and answer key. */
export const answerBasis = (el: ActivityElement) => fingerprint(`${el.kind}|${el.prompt ?? ''}|${shownWords(el)}`);

/** What the story-order check looked at: the slides in order, their topics and what they show and say. */
export const orderBasis = (deck: Deck) => fingerprint(deck.slides.map((s) => `${s.id}|${s.topic ?? ''}|${slideBasis(s)}`).join('||'));

/** Does the order need checking (a lesson of a few slides, changed since the last check)? */
export function needsOrderCheck(deck: Deck): boolean {
  return deck.slides.length >= 3 && deck.checks?.order?.from !== orderBasis(deck);
}

/** The quiz: questions in the pool, and asked at the end (at random) */
export const QUIZ_POOL = 8;
export const QUIZ_ASKED = 3;

/** What the end-of-lesson quiz is checked against: everything the lesson shows and says. */
export const quizBasis = (deck: Deck) =>
  fingerprint(deck.slides.map((s) => s.elements.map((e) => `${shownWords(e)}\n${spokenText(e)}`).join('|')).join('||'));
/** The quiz's questions as they are (a quiz patch only lands on the questions it started from). */
export const quizKey = (questions: QuizQuestion[] = []) => fingerprint(JSON.stringify(questions));

/** Does the quiz pool need writing (none yet) or checking again (the lesson changed)? */
export function needsQuiz(deck: Deck): boolean {
  if (deck.quiz?.off || !deck.slides.some((s) => slideBasis(s))) return false;
  return !deck.quiz || deck.quiz.from !== quizBasis(deck);
}

/**
 * Where a hands-on box's answers stand: not checked (or changed since), flagged (⚠),
 * fixed by the AI and not looked at yet, or fine.
 */
export function answerState(el: ActivityElement): 'unchecked' | 'flagged' | 'fixed' | 'ok' {
  const ac = el.answerCheck;
  if (!ac || ac.from !== answerBasis(el)) return 'unchecked';
  if (!ac.ok) return 'flagged';
  return ac.fixed?.length && !ac.fixesSeen && !ac.byPerson ? 'fixed' : 'ok';
}

/** Does a hands-on box need its answers checked (never checked, or changed since; a person's "look right" counts)? */
export function needsAnswerCheck(el: SlideElement): boolean {
  if (el.type !== 'activity' || !activityReady(el)) return false;
  return el.answerCheck?.from !== answerBasis(el);
}

/* The question bank (lib/canvas/bank.ts writes it, server side): what's needed, here so the editor sees it too */
export const BANK_PER_TOPIC = 6;
/** The deck's topics, in order (each name once) */
export function bankTopics(deck: Deck): string[] {
  return [...new Set(deck.slides.map((s) => s.topic?.trim()).filter((t): t is string => !!t))];
}
/** What a topic's bank questions are written from: its slides, what they show and say */
export const bankBasis = (deck: Deck, topic: string) =>
  fingerprint(deck.slides.filter((s) => s.topic?.trim() === topic).map((s) => `${slideBasis(s)}\n${s.elements.map(spokenText).join(' ')}`).join('||'));
/**
 * Topics whose questions need writing (none yet, or the topic's slides changed since), and topics
 * no longer in the lesson that still have AI-written questions (to be cleared)
 */
/**
 * The idea map (the Review tab's Idea map) for a lesson that has never had one: drafted once the class questions are
 * written, so each question gets its idea too. A lesson with a map, even an emptied one, is left as it is.
 * (Was: only drafted when someone pressed "Draft with AI", so a lesson the AI made had none.)
 */
export function needsConcepts(deck: Deck): boolean {
  return !deck.concepts && deck.slides.length >= 2 && !/^blue-catfish/.test(deck.lessonId);
}

/**
 * The lesson page's buttons in the lesson's language (lib/uiText.ts): needed for a lesson not in English with no copy
 * of the words yet, one in another language, or one made from an older list of them.
 */
export function needsUi(deck: Deck): string | null {
  const language = deck.profile?.language?.trim();
  if (!language || isEnglish(language)) return null;
  return deck.ui?.language === language && deck.ui.from === uiStringsKey() ? null : language;
}

export function needsBank(deck: Deck): string[] {
  if (deck.bank?.off) return [];
  const topics = bankTopics(deck);
  const gone = [...new Set((deck.bank?.questions ?? []).filter((q) => q.byAI && !topics.includes(q.topic)).map((q) => q.topic))];
  return [...topics.filter((t) => deck.bank?.from?.[t] !== bankBasis(deck, t)), ...gone];
}
/** The bank's answer slides' elements (they speak, so they need words and audio like any slide) */
export const bankElements = (deck: Deck) => (deck.bank?.off ? [] : deck.bank?.questions ?? []).flatMap((q) => q.slide.elements.map((el) => ({ q, el })));

/* The picture check (lib/canvas/pictures.ts, server side): library pictures the lesson doesn't use yet, added where a slide talks
   about something a picture would show. Here so the editor sees what's needed too. */
/** What the picture check looked at: the slide's boxes, where they are, what they say and show */
// (v4: searched per thing the slide names, up to 5 pictures, charts and diagrams kept as they are: suggestions made again)
export const pictureBasis = (slide: Slide) =>
  fingerprint('v5' + JSON.stringify(slide.elements.map((e) => [e.id, e.type, e.x, e.y, e.w, e.h, shownWords(e), e.type === 'image' ? e.src : ''])));
/** Pictures that count (not a background one) */
export const slidePictures = (slide: Slide) => slide.elements.filter((e) => e.type === 'image' && (e.z ?? 1) > 0).length;
/** Slides worth a picture check: they teach something (they speak), no hands-on box, fewer than 3 pictures already */
export const pictureCheckable = (slide: Slide) =>
  slide.elements.some((e) => speaksAtAll(e) && !!spokenText(e)) && !slide.elements.some((e) => e.type === 'activity') && slidePictures(slide) < 3;
export function needsPictureCheck(deck: Deck, slide: Slide): boolean {
  return pictureCheckable(slide) && deck.checks?.pictures?.[slide.id]?.from !== pictureBasis(slide);
}
export const pictureSkipKey = (slideId: string, from: string) => fingerprint(`${slideId}|${from}`);
/** Picture ideas still open: for the slide as it is now, not skipped (slide id → idea) */
export function openPictureIdeas(deck: Deck): { slideId: string; from: string; idea: PictureIdea }[] {
  const skips = new Set(deck.checks?.pictureSkips ?? []);
  return deck.slides.flatMap((s) => {
    const c = deck.checks?.pictures?.[s.id];
    return c?.idea && c.from === pictureBasis(s) && !skips.has(pictureSkipKey(s.id, c.from)) ? [{ slideId: s.id, from: c.from, idea: c.idea }] : [];
  });
}

export function needsTopic(slide: Slide): boolean {
  if (!slide.topic?.trim()) return true;
  return !!slide.topicByAI && slide.topicFrom !== fingerprint(slideBasis(slide));
}

export interface Todo {
  helpers: number;
  pointers: number;
  intros: number;
  /** Topics whose "guess first" question needs writing */
  guesses: number;
  captions: number;
  answers: number;
  quiz: number;
  order: number;
  /** Topics whose question bank needs writing */
  bank: number;
  /** Slides whose picture check needs doing */
  pictures: number;
  /** The idea map, never drafted */
  concepts: number;
  /** The lesson page's buttons, in the lesson's language */
  ui: number;
  topics: number;
  say: number;
  plain: number;
  audio: number;
}

export function countTodo(deck: Deck): Todo {
  const t: Todo = { helpers: 0, pointers: 0, intros: 0, guesses: 0, captions: 0, answers: 0, quiz: needsQuiz(deck) ? 1 : 0, order: needsOrderCheck(deck) ? 1 : 0, bank: needsBank(deck).length, concepts: needsConcepts(deck) ? 1 : 0, ui: needsUi(deck) ? 1 : 0, pictures: deck.slides.filter((sl) => needsPictureCheck(deck, sl)).length, topics: 0, say: 0, plain: 0, audio: 0 };
  // The bank's answer slides speak (no plain versions: they're answers)
  for (const { el } of bankElements(deck)) {
    if (needsSay(el)) t.say++;
    if (needsAudio(el)) t.audio++;
  }
  deck.slides.forEach((_, i) => {
    if (needsIntro(deck.slides, i)) t.intros++;
    if (needsGuess(deck, i)) t.guesses++;
    if (needsIntroAudio(deck.slides, i)) t.audio++;
  });
  for (const s of deck.slides) {
    if (needsTopic(s)) t.topics++;
    if (needsHelper(s)) t.helpers++;
    for (const e of s.elements) {
      if (needsSay(e)) t.say++;
      if (needsPlain(e)) t.plain++;
      if (needsAudio(e)) t.audio++;
      if (needsPlainAudio(e)) t.audio++;
      if (needsPointers(e)) t.pointers++;
      if (needsCaption(e, s)) t.captions++;
      if (needsAnswerCheck(e)) t.answers++;
    }
    // Helper elements speak too (no plain version: the helper IS the simpler way)
    for (const e of helperElements(s)) {
      if (needsAnswerCheck(e)) t.answers++;
      if (needsSay(e)) t.say++;
      if (needsAudio(e)) t.audio++;
      if (needsPointers(e)) t.pointers++;
    }
  }
  return t;
}

export const todoTotal = (t: Todo) => t.helpers + t.pointers + t.intros + t.guesses + t.captions + t.answers + t.quiz + t.order + t.bank + t.concepts + t.ui + t.pictures + t.topics + t.say + t.plain + t.audio;

/* -------------------------------------------------------- applying */

/** Element patches can be for the slide's elements, (helper: true) its helper's, or (bank: a question's id) a bank answer slide's. */
type At = { slideId: string; elId: string; helper?: boolean; bank?: string };
export type Patch =
  | { slideId: string; kind: 'topic'; topic: string; topicFrom: string }
  | { slideId: string; kind: 'helper'; helper: SlideHelper }
  | { slideId: string; kind: 'intro'; say: string; sayFrom: string }
  | { slideId: string; kind: 'guess'; guess: SlideGuess }
  | { slideId: string; kind: 'introAudio'; audioUrl: string; audioFor: string }
  | (At & { kind: 'caption'; caption: string; captionFrom: string })
  /** The answer check: corrected items / slider (if any) and the result; `from` = the box as it was checked */
  | (At & { kind: 'answerCheck'; from: string; items?: ActivityElement['items']; slider?: ActivityElement['slider']; check: NonNullable<ActivityElement['answerCheck']> })
  /** The quiz pool, checked against the lesson `from`; only onto the questions it started from (`prev`, quizKey) */
  | { slideId: ''; kind: 'quiz'; from: string; prev: string; questions: QuizQuestion[] }
  /** The idea map, for a lesson that had none */
  | { slideId: ''; kind: 'concepts'; concepts: DeckConcepts }
  /** The lesson page's buttons, in the lesson's language */
  | { slideId: ''; kind: 'ui'; ui: UiText }
  /** The story-order check's suggestions, for the lesson as it was (`from`, orderBasis) */
  | { slideId: ''; kind: 'order'; from: string; at: string; why?: string; moves: OrderMove[] }
  /** The picture check of a slide as it was (`from`, pictureBasis): the pictures it suggests, or none */
  | { slideId: string; kind: 'pictures'; from: string; at: string; idea: PictureIdea | null; note?: string }
  /** A topic's bank questions, written from the topic as it was (`from`, bankBasis): they replace its AI-written ones */
  | { slideId: ''; kind: 'bank'; topic: string; from: string; questions: BankQuestion[] }
  | (At & { kind: 'say'; say: string; sayFrom: string })
  | (At & { kind: 'plain'; plain: string; plainFrom: string })
  | (At & { kind: 'audio'; audioUrl: string; audioFor: string })
  | (At & { kind: 'plainAudio'; plainAudioUrl: string; plainAudioFor: string })
  | (At & { kind: 'pointers'; pointers: Pointer[]; pointersFrom: string });

/**
 * Applies AI results to a deck, but only where they still fit: the source is
 * unchanged and the field is still blank or AI-owned. Safe to run on a deck
 * that was edited while the AI was working. Returns how many were applied.
 */
export function applyPatches(deck: Deck, patches: Patch[]): number {
  let applied = 0;
  for (const p of patches) {
    if (p.kind === 'quiz') {
      // the lesson as it was checked, and nobody changed the questions meanwhile (or turned the quiz off)
      if (!deck.quiz?.off && quizBasis(deck) === p.from && quizKey(deck.quiz?.questions) === p.prev) {
        deck.quiz = { questions: structuredClone(p.questions), from: p.from };
        applied++;
      }
      continue;
    }
    if (p.kind === 'ui') {
      // (still the lesson's language: it may have been changed meanwhile)
      if (deck.profile?.language?.trim() === p.ui.language) { deck.ui = structuredClone(p.ui); applied++; }
      continue;
    }
    if (p.kind === 'concepts') {
      // (still none: someone may have drafted or made one meanwhile)
      if (!deck.concepts) { deck.concepts = structuredClone(p.concepts); applied++; }
      continue;
    }
    if (p.kind === 'order') {
      if (orderBasis(deck) === p.from) {
        deck.checks = { ...deck.checks, order: { from: p.from, at: p.at, why: p.why, moves: structuredClone(p.moves) } };
        applied++;
      }
      continue;
    }
    if (p.kind === 'pictures') {
      const sl = deck.slides.find((x) => x.id === p.slideId);
      if (sl && pictureBasis(sl) === p.from) {
        deck.checks = { ...deck.checks, pictures: { ...deck.checks?.pictures, [p.slideId]: { from: p.from, at: p.at, idea: p.idea ? structuredClone(p.idea) : null, ...(p.note ? { note: p.note } : {}) } } };
        applied++;
      }
      continue;
    }
    if (p.kind === 'bank') {
      // the topic as it was written for; a person's questions stay, and so does a bank turned off
      if (deck.bank?.off || bankBasis(deck, p.topic) !== p.from) continue;
      const topics = new Set(bankTopics(deck));
      const kept = (deck.bank?.questions ?? []).filter((q) => !(q.byAI && (q.topic === p.topic || !topics.has(q.topic))));
      const from = Object.fromEntries(Object.entries(deck.bank?.from ?? {}).filter(([t]) => topics.has(t)));
      // (a topic no longer in the lesson: its questions just go)
      deck.bank = topics.has(p.topic)
        ? { questions: [...kept, ...structuredClone(p.questions)], from: { ...from, [p.topic]: p.from } }
        : { questions: kept, from };
      applied++;
      continue;
    }
    // (a bank answer slide's element: found by its question)
    const bankId = 'bank' in p ? p.bank : undefined;
    const slide = bankId ? deck.bank?.questions.find((q) => q.id === bankId)?.slide : deck.slides.find((s) => s.id === p.slideId);
    if (!slide) continue;
    if (p.kind === 'topic') {
      if ((!slide.topic?.trim() || slide.topicByAI) && fingerprint(slideBasis(slide)) === p.topicFrom) {
        Object.assign(slide, { topic: p.topic, topicByAI: true, topicFrom: p.topicFrom });
        applied++;
      }
      continue;
    }
    if (p.kind === 'helper') {
      // Only into an empty or AI-drafted helper, and only if the slide is still what it was drafted from
      const h = slide.helper;
      if (!h?.off && (!h || !h.elements.length || h.byAI) && fingerprint(slideBasis(slide)) === p.helper.from) {
        slide.helper = structuredClone(p.helper);
        applied++;
      }
      continue;
    }
    if (p.kind === 'intro') {
      // Only into a blank or AI-written intro, and only for the topic it was written for
      if (!slide.intro?.off && (!introText(slide) || slide.intro?.sayByAI) && fingerprint(introBasis(slide)) === p.sayFrom) {
        slide.intro = { ...slide.intro, say: p.say, sayByAI: true, sayFrom: p.sayFrom };
        applied++;
      }
      continue;
    }
    if (p.kind === 'guess') {
      // Only where there's none, or an AI-written one, and only for the topic as it was
      const i = deck.slides.indexOf(slide as Slide);
      if (i >= 0 && !slide.guess?.off && (!slide.guess?.ask?.trim() || slide.guess.byAI) && fingerprint(guessBasis(deck.slides, i)) === p.guess.from) {
        slide.guess = structuredClone(p.guess);
        applied++;
      }
      continue;
    }
    if (p.kind === 'introAudio') {
      if (slide.intro && audioKey(introText(slide), false) === p.audioFor) {
        Object.assign(slide.intro, { audioUrl: p.audioUrl, audioFor: p.audioFor });
        applied++;
      }
      continue;
    }
    const el = (p.helper ? helperElements(slide) : slide.elements).find((e) => e.id === p.elId);
    if (!el) continue;
    switch (p.kind) {
      case 'say':
        if ((!el.say?.trim() || el.sayByAI) && fingerprint(sayBasis(el)) === p.sayFrom) {
          Object.assign(el, { say: p.say, sayByAI: true, sayFrom: p.sayFrom });
          applied++;
        }
        break;
      case 'plain':
        if ((!plainText(el) || el.plainByAI) && fingerprint(spokenText(el)) === p.plainFrom) {
          Object.assign(el, { plain: p.plain, plainByAI: true, plainFrom: p.plainFrom });
          applied++;
        }
        break;
      case 'audio':
        if (audioKey(spokenText(el), false) === p.audioFor) {
          Object.assign(el, { audioUrl: p.audioUrl, audioFor: p.audioFor });
          applied++;
        }
        break;
      case 'pointers':
        if ((el.pointers === undefined || el.pointersByAI) && fingerprint(pointersBasis(el)) === p.pointersFrom) {
          Object.assign(el, { pointers: p.pointers, pointersByAI: true, pointersFrom: p.pointersFrom });
          applied++;
        }
        break;
      case 'answerCheck':
        // only onto the box as it was checked (a person's edit since wins, and gets checked next time)
        if (el.type === 'activity' && answerBasis(el) === p.from) {
          Object.assign(el, { ...(p.items ? { items: structuredClone(p.items) } : {}), ...(p.slider ? { slider: structuredClone(p.slider) } : {}), answerCheck: { ...p.check } });
          applied++;
        }
        break;
      case 'caption':
        if (el.type === 'image' && !el.captionOff && (!el.caption?.trim() || el.captionByAI) && fingerprint(el.alt?.trim() ?? '') === p.captionFrom) {
          Object.assign(el, { caption: p.caption, captionByAI: true, captionFrom: p.captionFrom });
          applied++;
        }
        break;
      case 'plainAudio':
        if (audioKey(plainText(el), true) === p.plainAudioFor) {
          Object.assign(el, { plainAudioUrl: p.plainAudioUrl, plainAudioFor: p.plainAudioFor });
          applied++;
        }
        break;
    }
  }
  return applied;
}

/** A clip may only be played if it says exactly the current words. */
export function currentAudio(el: SlideElement, mode: 'normal' | 'plain'): string | undefined {
  if (mode === 'plain') {
    const plain = plainText(el);
    return plain && el.plainAudioUrl && el.plainAudioFor === audioKey(plain, true) && storedHere(el.plainAudioUrl) ? el.plainAudioUrl : undefined;
  }
  const spoken = spokenText(el);
  return spoken && el.audioUrl && el.audioFor === audioKey(spoken, false) && storedHere(el.audioUrl) ? el.audioUrl : undefined;
}
