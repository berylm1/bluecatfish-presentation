import type { ActivityElement, ChartElement, DiagramElement, SlideElement } from '@/lib/canvas/types';
import { newId } from './useEditorDeck';

/*
 * Starting points for the editor's "Chart" and "Hands-on" menus: filled in with everyday examples (fruit, plants,
 * the water cycle…) so they draw straight away, whatever the lesson is about; change the words in the panel on the
 * right. (Or "Hands-on slide from this slide" has the AI make one from what the slide teaches.)
 * (Was: every example was about blue catfish.)
 */

// The Chart menu, in groups (the shapes are their own group, each with its own button: SHAPES)
export type VisualKind = 'bar' | 'line' | 'pie' | DiagramElement['kind'];
export const VISUAL_GROUPS: [string, [VisualKind, string][]][] = [
  ['Charts', [['bar', 'Bar chart'], ['line', 'Line chart (over time)'], ['pie', 'Pie chart (parts of a whole)']]],
  ['Diagrams', [['steps', 'Steps (arrows)'], ['cycle', 'Cycle (round a circle)'], ['timeline', 'Timeline'], ['compare', 'Compare (two columns)'], ['sizes', 'Sizes (circles)'], ['table', 'Table']]],
  ['Math', [['numberline', 'Number line'], ['fraction', 'Fraction bars'], ['graph', 'Graph'], ['worked', 'Worked example'], ['area', 'Area model or array'], ['clock', 'Clock faces'], ['money', 'Coins and notes']]],
];
export const VISUAL_KINDS: [VisualKind, string][] = [...VISUAL_GROUPS.flatMap(([, kinds]) => kinds), ['shape', 'Shapes and angles']];

// The shapes a "Shapes" box can draw (components/canvas/MoreVisuals.tsx), and what's written under each to begin with
export const SHAPES: [string, string][] = [
  ['triangle', '3 sides'], ['right triangle', 'one square corner'], ['square', '4 equal sides'], ['rectangle', '4 square corners'],
  ['circle', 'round, no corners'], ['pentagon', '5 sides'], ['hexagon', '6 sides'], ['octagon', '8 sides'],
];
export const isAngle = (label: string) => /angle/i.test(label) && !/triangle|rectangle/i.test(label);
export const angleName = (deg: number) => (deg < 90 ? 'an acute angle' : deg === 90 ? 'a right angle' : deg < 180 ? 'an obtuse angle' : 'a straight angle');

/** A box with one shape in it, or (deg) one angle of that many degrees */
export function shapeTemplate(shape: string, deg?: number): SlideElement {
  const item = deg !== undefined
    ? { label: 'angle', value: Math.max(1, Math.min(180, Math.round(deg))), detail: angleName(Math.round(deg)) }
    : { label: shape, detail: SHAPES.find(([n]) => n === shape)?.[1] };
  return { id: newId('el'), x: 35, y: 24, w: 30, h: 56, silent: true, type: 'diagram', kind: 'shape', items: [item] };
}

export const ACTIVITY_GROUPS: [string, [ActivityElement['kind'], string][]][] = [
  ['Sort and order', [['sort', 'Sort into groups'], ['order', 'Put in order'], ['match', 'Match the pairs']]],
  ['Questions', [['answer', 'Type the answer'], ['blank', 'Fill in the blank'], ['cards', 'Guess & flip cards']]],
  ['Explore', [['hotspots', 'Explore a picture'], ['slider', 'Slider']]],
];
export const ACTIVITY_KINDS = ACTIVITY_GROUPS.flatMap(([, kinds]) => kinds);

export function visualTemplate(kind: VisualKind): SlideElement {
  const box = { id: newId('el'), x: 10, y: 22, w: 80, h: 62, silent: true as const };
  if (kind === 'bar' || kind === 'line' || kind === 'pie') {
    const bars: ChartElement['bars'] = kind === 'line'
      ? [{ label: 'Week 1', value: 2 }, { label: 'Week 2', value: 5 }, { label: 'Week 3', value: 9 }, { label: 'Week 4', value: 14 }]
      : kind === 'pie'
        ? [{ label: 'Water', value: 71 }, { label: 'Land', value: 29 }]
        : [{ label: 'Apples', value: 12 }, { label: 'Bananas', value: 9 }, { label: 'Oranges', value: 5 }];
    return { ...box, type: 'chart', kind: kind === 'bar' ? undefined : kind, bars, unit: kind === 'bar' ? 'votes' : kind === 'pie' ? '%' : 'cm',
      alt: 'Example numbers: replace them with real ones' };
  }
  if (kind === 'shape') return { ...box, type: 'diagram', kind: 'shape', items: [{ label: 'triangle', detail: '3 sides' }, { label: 'square', detail: '4 equal sides' }, { label: 'angle', value: 60, detail: 'an acute angle' }] };
  const items: Record<string, DiagramElement['items']> = {
    steps: [{ label: 'Read the question' }, { label: 'Work it out' }, { label: 'Check your answer' }],
    cycle: [{ label: 'Evaporation' }, { label: 'Condensation' }, { label: 'Precipitation' }, { label: 'Collection' }],
    timeline: [{ label: 'Long ago', detail: 'How it began' }, { label: 'Later', detail: 'What changed' }, { label: 'Today', detail: 'How it is now' }],
    compare: [{ label: 'Letters by post', detail: 'Messages in seconds' }, { label: 'Candles and lamps', detail: 'Electric lights' }],
    sizes: [{ label: 'Mouse', value: 1 }, { label: 'Cat', value: 4 }, { label: 'Dog', value: 30 }],
    numberline: [{ label: '1/4', value: 0.25 }, { label: '3/4', value: 0.75 }],
    fraction: [{ label: '1/2' }, { label: '2/4', detail: 'the same amount' }],
    graph: [{ label: '', x: 0, value: 1 }, { label: '', x: 1, value: 3 }, { label: '', x: 2, value: 5 }, { label: '', x: 3, value: 7 }],
    area: [{ label: '3 × 4 = 12' }],
    clock: [{ label: '3:00', detail: 'three o’clock' }, { label: '3:30', detail: 'half past three' }],
    money: [{ label: '25¢', value: 2, detail: '2 quarters' }, { label: '10¢', value: 1, detail: '1 dime' }],
    table: [{ label: 'Day | Temperature (°C)' }, { label: 'Monday | 18' }, { label: 'Tuesday | 21' }, { label: 'Wednesday | 19' }],
    worked: [{ label: '1/2 + 1/3', detail: 'the bottoms differ' }, { label: '= 3/6 + 2/6', detail: 'make them both sixths' }, { label: '= 5/6', detail: 'add the tops' }],
  };
  return {
    ...box, type: 'diagram', kind, items: kind === 'graph' ? items.graph.map((p) => ({ ...p, label: `(${p.x}, ${p.value})` })) : items[kind],
    columns: kind === 'compare' ? ['Long ago', 'Today'] : kind === 'graph' ? ['x', 'y'] : undefined, unit: kind === 'sizes' ? 'kg' : undefined,
    ...(kind === 'numberline' ? { from: 0, to: 1, parts: 4 } : {}), ...(kind === 'area' ? { from: 3, to: 4 } : {}), ...(kind === 'money' ? { unit: '60¢' } : {}), ...(kind === 'graph' ? { connect: true } : {}),
    // (a worked example is talked through, one line at a time: it speaks)
    ...(kind === 'worked' ? { silent: undefined } : {}),
  };
}

export function activityTemplate(kind: ActivityElement['kind']): SlideElement {
  const box = { id: newId('el'), x: 6, y: 20, w: 88, h: 74 };
  const by: Record<string, Omit<ActivityElement, 'id' | 'x' | 'y' | 'w' | 'h' | 'type'>> = {
    sort: { kind: 'sort', prompt: 'Living or not living?', groups: ['Living', 'Not living'],
      items: [{ text: 'Tree', group: 0 }, { text: 'Dog', group: 0 }, { text: 'Rock', group: 1 }, { text: 'Cloud', group: 1 }],
      say: 'Your turn! Some of these things are alive, and some are not. Drag each one into the group where you think it belongs.' },
    order: { kind: 'order', prompt: 'How does a plant grow? Tap in order',
      items: [{ text: 'Plant the seed' }, { text: 'Water it' }, { text: 'It sprouts' }, { text: 'It flowers' }],
      say: 'Your turn! These steps got mixed up. Tap them in the order they happen, starting with the first.' },
    cards: { kind: 'cards', prompt: 'Guess first, then tap to flip',
      items: [{ text: 'What is the biggest planet?', back: 'Jupiter' }, { text: 'How many continents are there?', back: 'Seven' }, { text: 'What do plants need to grow?', back: 'Light, water and air' }],
      say: 'Your turn! Make a guess for each card first, then tap it to flip it over and see if you were right.' },
    hotspots: { kind: 'hotspots', prompt: 'Tap the spots to explore', src: '/canvas-sample/plant.svg', alt: 'A flowering plant in the soil',
      items: [{ text: 'Flower', back: 'Makes seeds for new plants', x: 50, y: 25 }, { text: 'Leaf', back: 'Makes food from sunlight', x: 30, y: 57 }, { text: 'Roots', back: 'Drink water from the soil', x: 50, y: 88 }],
      say: 'Your turn! Each orange spot hides something about the parts of a plant. Tap them one by one to find out.' },
    slider: { kind: 'slider', prompt: 'Slide to watch it grow', src: '/canvas-sample/plant.svg', alt: 'A flowering plant',
      slider: { label: 'Time', unit: 'weeks', min: 0, max: 8, step: 1, stops: [
        { at: 0, text: 'A seed in the soil', scale: 0.3 }, { at: 2, text: 'A small sprout', scale: 0.55 }, { at: 5, text: 'Leaves and a stem', scale: 0.85 }, { at: 8, text: 'In flower!', scale: 1.1 }] },
      say: 'Your turn! Drag the slider to let the weeks go by, and watch how the plant grows.' },
    blank: { kind: 'blank', prompt: 'Pick the word that fits', groups: ['sinks', 'boils'],
      items: [{ text: 'The sun ___ in the east.', back: 'rises' }, { text: 'Water ___ when it gets very cold.', back: 'freezes' }],
      say: 'Your turn! Each sentence has a word missing. Tap the word that fits in the blank.' },
    match: { kind: 'match', prompt: 'Tap a word, then what goes with it',
      items: [{ text: 'Noun', back: 'A person, place or thing' }, { text: 'Verb', back: 'An action word' }, { text: 'Adjective', back: 'A describing word' }],
      say: 'Your turn! Tap a word on the left, then tap what it means on the right. Match them all.' },
    answer: { kind: 'answer', prompt: 'Type your answer, then press Check',
      items: [{ text: 'What is 7 × 8?', back: '56 | fifty-six' }, { text: 'How many days are in a week?', back: '7 | seven' }],
      say: 'Your turn! Type your answer in the box and press Check. Numbers are fine as digits or words.' },
  };
  return { ...box, type: 'activity', ...by[kind] } as ActivityElement;
}
