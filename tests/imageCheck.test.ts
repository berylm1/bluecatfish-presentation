import { describe, expect, it, vi } from 'vitest';

// (the AI isn't asked in these tests)
vi.mock('@/lib/canvas/ai', () => ({ chatVision: vi.fn() }));
import { chatVision } from '@/lib/canvas/ai';
import { sniffPicture, suitablePicture } from '@/lib/imageCheck';

const bytes = (...b: (number | string)[]) => Buffer.concat(b.map((x) => (typeof x === 'string' ? Buffer.from(x, 'latin1') : Buffer.from([x]))).concat(Buffer.alloc(16)));

describe('sniffPicture: what an upload really is, from its bytes', () => {
  it.each([
    ['a JPG', bytes(0xff, 0xd8, 0xff, 0xe0), 'image/jpeg'],
    ['a PNG', bytes(0x89, 'PNG\r\n\x1a\n'), 'image/png'],
    ['a GIF', bytes('GIF89a'), 'image/gif'],
    ['a WebP', bytes('RIFF', 0, 0, 0, 0, 'WEBP'), 'image/webp'],
  ])('%s', (_, b, type) => expect(sniffPicture(b)).toBe(type));
  it.each([
    ['a web page', Buffer.from('<html><script>alert(1)</script></html>')],
    ['an SVG with code in it', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')],
    ['a PDF', Buffer.from('%PDF-1.7 ......')],
    ['nothing', Buffer.alloc(0)],
  ])('%s is not a picture', (_, b) => expect(sniffPicture(b)).toBeNull());
});

describe('suitablePicture: the AI looks first', () => {
  it('passes what the AI says is suitable', async () => {
    vi.mocked(chatVision).mockResolvedValueOnce('{"suitable": true}');
    expect(await suitablePicture(Buffer.from('x'), 'image/png')).toEqual({ ok: true });
  });
  it('stops what it says is not, with why', async () => {
    vi.mocked(chatVision).mockResolvedValueOnce('{"suitable": false, "why": "graphic violence"}');
    expect(await suitablePicture(Buffer.from('x'), 'image/png')).toEqual({ ok: false, why: 'graphic violence' });
  });
  it("lets nothing through when the AI can't be asked", async () => {
    vi.mocked(chatVision).mockRejectedValueOnce(new Error('down'));
    expect((await suitablePicture(Buffer.from('x'), 'image/png')).ok).toBe(false);
    vi.mocked(chatVision).mockResolvedValueOnce('not json');
    expect((await suitablePicture(Buffer.from('x'), 'image/png')).ok).toBe(false);
  });
});
