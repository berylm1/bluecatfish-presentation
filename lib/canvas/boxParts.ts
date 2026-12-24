import type { SlideElement } from './types';

/*
 * What the editor calls each kind of box, and the kinds a chart, a diagram and a hands-on box can be: named in one
 * place for the settings row above the slide (components/editor/BoxRow.tsx).
 */
type KindOf<T extends SlideElement['type']> = NonNullable<Extract<SlideElement, { type: T }> extends { kind?: infer K } ? K : never>;

/** [kind, what it's called, what it's for] */
export const CHART_KINDS: [KindOf<'chart'>, string, string][] = [
  ['bar', 'Bars', 'how big, how many'], ['line', 'Line', 'a change over time; label = when'], ['pie', 'Pie', 'parts of a whole'],
];
export const DIAGRAM_KINDS: [KindOf<'diagram'>, string, string][] = [
  ['steps', 'Steps', 'boxes joined by arrows'], ['cycle', 'Cycle', 'round a circle'], ['timeline', 'Timeline', 'label = when'],
  ['compare', 'Two columns', 'side by side'], ['sizes', 'Sizes', 'circles by value'], ['table', 'Table', 'rows and columns'],
  ['numberline', 'Number line', 'points on a line'], ['fraction', 'Fraction bars', '3/4 = 3 of 4 shaded'], ['graph', 'Graph', 'points on x and y'],
  ['worked', 'Worked example', 'one line at a time'], ['area', 'Area model', 'rows by columns'], ['clock', 'Clock faces', '3:45'],
  ['money', 'Coins and notes', '25¢, $5'], ['shape', 'Shapes', 'and angles'],
];
export const ACTIVITY_KINDS: [KindOf<'activity'>, string, string][] = [
  ['sort', 'Sort', 'drag each item into its group'], ['order', 'Order', 'tap the steps in the right order'], ['cards', 'Cards', 'guess, then flip to check'],
  ['hotspots', 'Explore', 'tap spots on a picture'], ['slider', 'Slider', 'move it and watch what changes'], ['answer', 'Type the answer', 'math, spelling, short facts'],
  ['blank', 'Fill in the blank', 'a sentence with a word missing'], ['match', 'Match the pairs', 'a word and what goes with it'],
];

const named = (kinds: [string, string, string][], kind: string) => kinds.find(([k]) => k === kind)?.[1];

/** What a box is called */
export const boxName = (el: SlideElement): string =>
  el.type === 'text' ? 'Text box' : el.type === 'image' ? 'Picture' : el.type === 'activity' ? 'Hands-on'
    : el.type === 'chart' ? 'Chart' : el.kind === 'compare' ? 'Table' : named(DIAGRAM_KINDS, el.kind) ?? 'Diagram';

/** "1st", "2nd", "3rd", "4th"… */
export const nth = (n: number): string => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
