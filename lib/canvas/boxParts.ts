import type { SlideElement } from './types';

/*
 * The settings a box on a slide has, as the editor's second toolbar row names them (components/editor/BoxRow.tsx). One
 * part shows at a time in the side panel (components/editor/Inspector.tsx).
 */
export type BoxPart = 'shows' | 'says' | 'order' | 'place';
export const BOX_PARTS: BoxPart[] = ['shows', 'says', 'order', 'place'];

/** The parts this box has: one that doesn't speak has no speaking order (nor a laser, which points while it's spoken of) */
export const partsOf = (el: SlideElement): BoxPart[] => (el.silent ? ['shows', 'says', 'place'] : BOX_PARTS);

/** The part to show for this box: the one that was open, if it has it */
export const partFor = (el: SlideElement, open: BoxPart): BoxPart => (partsOf(el).includes(open) ? open : 'shows');

/** What a box is called */
export const boxName = (el: SlideElement): string =>
  el.type === 'text' ? 'Text box' : el.type === 'chart' ? 'Chart' : el.type === 'diagram' ? 'Diagram' : el.type === 'activity' ? 'Hands-on box' : 'Picture';
