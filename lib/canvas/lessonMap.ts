import type { Deck } from './types';
import { conceptMap } from './concepts';
import { topicIndexes } from './queue';

/*
 * "Where am I?" (LESSON_MAP, lib/settings.ts): the lesson as a map a learner can open. Its topics, and in each the ideas
 * its slides teach (Deck.concepts); a topic with none (no idea map, or it's switched off): its slides' titles.
 */

export type MapStop = { id: string; name: string; means?: string; slide: number };
export type MapTopic = { name: string; from: number; to: number; stops: MapStop[] };
/** here: being taught now. done: taught. reached: as far as the lesson got (after going back). ahead: still to come */
export type StopState = 'done' | 'here' | 'reached' | 'ahead';

export function lessonMap(deck: Deck): MapTopic[] {
  const topicOf = topicIndexes(deck.slides);
  const at = new Map(deck.slides.map((s, i) => [s.id, i]));
  const ideas: MapStop[] = (conceptMap(deck)?.ideas ?? []).flatMap((c) => {
    const slide = at.get(c.slide);
    return slide === undefined || !c.name?.trim() ? [] : [{ id: c.id, name: c.name.trim(), means: c.means?.trim() || undefined, slide }];
  });
  const out: MapTopic[] = [];
  topicOf.forEach((t, i) => {
    if (out[t]) out[t].to = i;
    else out[t] = { name: deck.slides[i].topic?.trim() ?? '', from: i, to: i, stops: [] };
  });
  for (const t of out) {
    t.stops = ideas.filter((s) => s.slide >= t.from && s.slide <= t.to).sort((a, b) => a.slide - b.slide);
    if (t.stops.length) continue;
    const seen = new Set([t.name.toLowerCase()]);
    for (let i = t.from; i <= t.to; i++) {
      const title = deck.slides[i].elements.find((e) => e.type === 'text' && e.style === 'title');
      const name = title?.type === 'text' ? title.text.replace(/\s+/g, ' ').trim() : '';
      if (name && !seen.has(name.toLowerCase())) { seen.add(name.toLowerCase()); t.stops.push({ id: deck.slides[i].id, name, slide: i }); }
    }
  }
  return out;
}

/** Each stop's state with the lesson on slide `at`, having got to `furthest` (finished: everything's done) */
export function mapStates(map: MapTopic[], at: number, furthest: number, finished = false): Map<string, StopState> {
  const out = new Map<string, StopState>();
  // the ideas being taught: this slide's, else (a slide with none of its own) the ones just before it in the topic
  const topic = map.find((t) => at >= t.from && at <= t.to);
  const now = topic?.stops.filter((s) => s.slide <= at).pop()?.slide;
  const far = Math.max(at, furthest);
  for (const t of map) for (const s of t.stops) {
    out.set(s.id, finished ? 'done' : s.slide === now && t === topic ? 'here' : s.slide < far ? 'done' : s.slide === far ? 'reached' : 'ahead');
  }
  return out;
}
