'use client';

import { useCallback, useRef, useState } from 'react';
import type { Deck, Slide, SlideElement } from '@/lib/canvas/types';
import { applyPatches, type Patch } from '@/lib/canvas/aiFields';
import { coverOf, defaultCover } from '@/lib/canvas/cover';

// The deck being edited, with undo/redo. Typing and dragging are grouped:
// changes with the same `group` in quick succession make one undo step.

const HISTORY_LIMIT = 100;
const GROUP_MS = 1200;

export const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function blankSlide(topic?: string): Slide {
  return {
    id: newId('s'),
    topic,
    background: { color: '#ffffff' },
    elements: [
      { id: newId('el'), type: 'text', x: 5, y: 5, w: 90, h: 13, text: 'New slide', style: 'title', color: '#0b3b5c', silent: true },
    ],
  };
}

export function blankDeck(lessonId: string, title: string): Deck {
  return { lessonId, title, source: 'hand', slides: [blankSlide()] };
}

/** A copy with fresh ids, for duplicating. */
export function cloneSlide(slide: Slide): Slide {
  const copy: Slide = structuredClone(slide);
  copy.id = newId('s');
  const ids = new Map<string, string>();
  copy.elements = copy.elements.map((e) => { const id = newId('el'); ids.set(e.id, id); return { ...e, id }; });
  // The helper's links (same id = morphs from that element) follow the new ids
  if (copy.helper) copy.helper.elements = copy.helper.elements.map((e) => ({ ...e, id: ids.get(e.id) ?? newId('el') }));
  return copy;
}

/** Which version of the slide is being edited: the slide, or its helper (what it morphs into when a learner is lost);
 *  or 'cover', the lesson's cover (lib/canvas/cover.ts), whichever slide is open */
export type Layer = 'main' | 'helper' | 'cover';

/** The elements a layer edits; editing the helper by hand makes it a person's (the AI won't redraft it). */
export function elementsOf(s: Slide, layer: Exclude<Layer, 'cover'>): SlideElement[] {
  if (layer === 'main') return s.elements;
  s.helper ??= { elements: [] };
  s.helper.byAI = undefined;
  s.helper.off = undefined;
  return s.helper.elements;
}

/** The elements being edited on any layer: the open slide's, its helper's, or the cover's (made from the lesson's
 *  details the first time it's changed) */
export function layerElements(d: Deck, slideIdx: number, layer: Layer): SlideElement[] {
  if (layer === 'cover') return coverToEdit(d).elements;
  return elementsOf(d.slides[Math.min(slideIdx, d.slides.length - 1)], layer);
}
/** The cover, made the lesson's own (from its details) so it can be changed */
export function coverToEdit(d: Deck): Slide {
  if (!d.cover) d.cover = defaultCover(d);
  return d.cover;
}

/** The helper as a slide (for the canvas): same background, its own elements. */
export const helperView = (s: Slide): Slide => ({ id: `${s.id}~helper`, topic: s.topic, background: s.background, elements: s.helper?.elements ?? [] });

export function useEditorDeck(initial: Deck) {
  const [deck, setDeck] = useState<Deck>(initial);
  const [layer, setLayer] = useState<Layer>('main');
  const [slideIdx, setSlideIdx] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const past = useRef<Deck[]>([]);
  const future = useRef<Deck[]>([]);
  const lastGroup = useRef<{ key: string; at: number } | null>(null);
  const deckRef = useRef(deck);
  deckRef.current = deck;
  // How many edits so far (not the AI's fill-ins): a save checks nothing was edited while it was sending
  const edits = useRef(0);

  /** Apply a change. `group` merges quick repeats (typing, dragging) into one undo step. */
  const change = useCallback((fn: (d: Deck) => void, group?: string) => {
    const now = Date.now();
    const merge = group && lastGroup.current?.key === group && now - lastGroup.current.at < GROUP_MS;
    if (!merge) {
      past.current.push(deckRef.current);
      if (past.current.length > HISTORY_LIMIT) past.current.shift();
      future.current = [];
    }
    lastGroup.current = group ? { key: group, at: now } : null;
    const next = structuredClone(deckRef.current);
    fn(next);
    deckRef.current = next;
    setDeck(next);
    setDirty(true);
    edits.current++;
  }, []);

  const undo = useCallback(() => {
    const prev = past.current.pop();
    if (!prev) return;
    future.current.push(deckRef.current);
    lastGroup.current = null;
    deckRef.current = prev;
    setDeck(prev);
    setDirty(true);
    edits.current++;
    setSlideIdx((i) => Math.min(i, prev.slides.length - 1));
  }, []);

  const redo = useCallback(() => {
    const next = future.current.pop();
    if (!next) return;
    past.current.push(deckRef.current);
    lastGroup.current = null;
    deckRef.current = next;
    setDeck(next);
    setDirty(true);
    edits.current++;
    setSlideIdx((i) => Math.min(i, next.slides.length - 1));
  }, []);

  /** Replace everything (loading a lesson, Start from AI). */
  const reset = useCallback((d: Deck, markDirty = false) => {
    past.current = [];
    future.current = [];
    lastGroup.current = null;
    deckRef.current = d;
    setDeck(d);
    setSlideIdx(0);
    setLayer('main');
    setSelected(null);
    setDirty(markDirty);
  }, []);

  /**
   * AI results from the server: applied where they still fit, without an undo
   * step or "unsaved changes" (the server already saved them). Applied to the
   * undo history too, so undoing an edit doesn't throw the AI's work away.
   */
  const applyRemote = useCallback((patches: Patch[]) => {
    if (!patches.length) return;
    for (const snap of [...past.current, ...future.current]) applyPatches(snap, patches);
    const next = structuredClone(deckRef.current);
    if (applyPatches(next, patches) > 0) {
      deckRef.current = next;
      setDeck(next);
    }
  }, []);

  /**
   * Notes about the lesson that aren't edits (what a check found, a "fine as
   * it is"): kept through undo/redo (no undo step), but unsaved until saved.
   */
  const annotate = useCallback((fn: (d: Deck) => void) => {
    for (const snap of [...past.current, ...future.current]) fn(snap);
    const next = structuredClone(deckRef.current);
    fn(next);
    deckRef.current = next;
    setDeck(next);
    setDirty(true);
    edits.current++;
  }, []);

  /** A change the server already saved (e.g. the recap written on publish): no undo step, not "unsaved". */
  const mergeRemote = useCallback((fn: (d: Deck) => void) => {
    for (const snap of [...past.current, ...future.current]) fn(snap);
    const next = structuredClone(deckRef.current);
    fn(next);
    deckRef.current = next;
    setDeck(next);
  }, []);

  const mainSlide = deck.slides[Math.min(slideIdx, deck.slides.length - 1)];
  // On the helper layer the canvas, inspector and tools all work on the helper
  const slide = layer === 'cover' ? coverOf(deck) : layer === 'helper' && mainSlide ? helperView(mainSlide) : mainSlide;
  const element: SlideElement | null = slide?.elements.find((e) => e.id === selected) ?? null;

  /** Change the selected element (or any element on the current slide by id). */
  const updateElement = useCallback((id: string, patch: Partial<SlideElement>, group?: string) => {
    change((d) => {
      const el = layerElements(d, slideIdx, layer).find((e) => e.id === id);
      if (el) Object.assign(el, patch);
    }, group ?? `el:${layer}:${id}:${Object.keys(patch).join(',')}`);
  }, [change, slideIdx, layer]);

  const updateSlide = useCallback((patch: Partial<Slide>, group?: string) => {
    change((d) => {
      Object.assign(layer === 'cover' ? coverToEdit(d) : d.slides[Math.min(slideIdx, d.slides.length - 1)], patch);
    }, group ?? `slide:${layer === 'cover' ? 'cover' : slideIdx}:${Object.keys(patch).join(',')}`);
  }, [change, slideIdx, layer]);

  // Opening a slide leaves the cover
  const openSlide = useCallback((v: number | ((i: number) => number)) => {
    setLayer((l) => (l === 'cover' ? 'main' : l));
    setSlideIdx(v);
  }, []);

  return {
    editCount: () => edits.current,
    deck, slide, mainSlide, slideIdx, setSlideIdx: openSlide, element, selected, setSelected, layer, setLayer,
    dirty, setDirty, change, undo, redo, reset, updateElement, updateSlide, applyRemote, mergeRemote, annotate,
    canUndo: past.current.length > 0, canRedo: future.current.length > 0,
  };
}
