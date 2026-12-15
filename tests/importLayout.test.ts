import { describe, expect, it } from 'vitest';
import { besidePictures } from '@/lib/canvas/importLayout';

describe('imported slides: text beside the pictures, not under them', () => {
  it('a full-width text box with a picture on the right stops before it', () => {
    expect(besidePictures({ x: 5, y: 24, w: 90, h: 68 }, [{ x: 60, y: 27, w: 30, h: 25 }])).toEqual({ x: 5, y: 24, w: 53, h: 68 });
  });
  it('a picture on the left: the text starts after it', () => {
    expect(besidePictures({ x: 5, y: 24, w: 90, h: 68 }, [{ x: 5, y: 30, w: 35, h: 40 }])).toEqual({ x: 42, y: 24, w: 53, h: 68 });
  });
  it('no room at the side (a wide picture): above it', () => {
    expect(besidePictures({ x: 5, y: 20, w: 90, h: 70 }, [{ x: 10, y: 55, w: 80, h: 35 }])).toEqual({ x: 5, y: 20, w: 90, h: 33 });
  });
  it('apart already, or only touching: left as it is', () => {
    const t = { x: 5, y: 24, w: 50, h: 60 };
    expect(besidePictures(t, [{ x: 60, y: 24, w: 30, h: 30 }])).toEqual(t);
    expect(besidePictures(t, [{ x: 54, y: 24, w: 30, h: 30 }])).toEqual(t);
  });
  it('other fields are kept', () => {
    expect(besidePictures({ x: 5, y: 24, w: 90, h: 68, text: 'Hi', title: false }, [{ x: 60, y: 27, w: 30, h: 25 }])).toMatchObject({ text: 'Hi', title: false, w: 53 });
  });
});
