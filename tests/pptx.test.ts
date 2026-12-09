import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import JSZip from 'jszip';
import { DOMParser } from '@xmldom/xmldom';
import { readPptx } from '@/lib/canvas/pptx';

// tests/fixtures/volcanoes.pptx: made with python-pptx (placeholders that take their place from the layout, a picture
// with alt text, speaker notes, a group, a table, a hidden slide)
const parse = (s: string) => new DOMParser().parseFromString(s, 'text/xml') as unknown as Document;
const file = () => readFileSync(new URL('./fixtures/volcanoes.pptx', import.meta.url));

describe('turning a PowerPoint file into a lesson (lib/canvas/pptx.ts)', () => {
  it('reads the slides in order, their titles, text, pictures and notes; a hidden slide is skipped', async () => {
    const d = await readPptx(file(), parse);
    expect(d.title).toBe('Volcanoes 101');
    expect(d.slides).toHaveLength(3);
    expect(d.skipped).toBe(1);
    expect(d.slides[0].texts[0]).toMatchObject({ text: 'How Volcanoes Work', title: true });
    expect(d.slides[0].notes).toBe('Welcome everyone. Today we explore volcanoes.');
    expect(d.slides[1].texts[1].text).toBe('Hot rock is lighter\nIt pushes up through cracks');
    expect(d.slides[1].pictures[0]).toMatchObject({ path: 'ppt/media/image1.png', alt: 'A diagram of magma rising', x: 60 });
    expect((await d.picture('ppt/media/image1.png'))?.length).toBeGreaterThan(100);
  });
  it('a placeholder without a place of its own takes its layout’s', async () => {
    const d = await readPptx(file(), parse);
    expect(d.slides[1].texts[0]).toMatchObject({ x: 5, y: 4, w: 90 });
  });
  it('groups and tables', async () => {
    const texts = (await readPptx(file(), parse)).slides[2].texts.map((t) => t.text);
    expect(texts).toEqual(['Types of volcano', 'Shield: gentle slopes', 'Cone: steep and explosive', 'Type | Example\nShield | Mauna Loa']);
  });
  it('every box is inside the slide', async () => {
    for (const s of (await readPptx(file(), parse)).slides) {
      for (const b of [...s.texts, ...s.pictures]) {
        expect(b.x).toBeGreaterThanOrEqual(0);
        expect(b.x + b.w).toBeLessThanOrEqual(100.01);
        expect(b.y + b.h).toBeLessThanOrEqual(100.01);
      }
    }
  });
  it('not a PowerPoint file: says so', async () => {
    const zip = new JSZip();
    zip.file('hello.txt', 'hi');
    await expect(readPptx(await zip.generateAsync({ type: 'uint8array' }), parse)).rejects.toThrow(/PowerPoint/);
    await expect(readPptx(new TextEncoder().encode('not a zip'), parse)).rejects.toThrow(/PowerPoint/);
  });
  it('a picture outside the file is never followed (external links)', async () => {
    const zip = await JSZip.loadAsync(file());
    const rels = 'ppt/slides/_rels/slide2.xml.rels';
    zip.file(rels, (await zip.file(rels)!.async('string')).replace(/Target="\.\.\/media\/image1\.png"/, 'Target="https://example.org/x.png" TargetMode="External"'));
    const d = await readPptx(await zip.generateAsync({ type: 'uint8array' }), parse);
    expect(d.slides[1].pictures).toEqual([]);
  });
});
