import { describe, expect, it } from 'vitest';
import { UI_STRINGS } from '@/lib/uiText';

describe('calm mode and easier reading', () => {
  it('their words in the menu are translated with the lesson', () => {
    for (const s of ['Calm mode', 'Just you and the professor: no classmates, sounds or movement', 'Easier reading', 'More space between letters and lines, on a softer page']) {
      expect(UI_STRINGS).toContain(s);
    }
  });
});
