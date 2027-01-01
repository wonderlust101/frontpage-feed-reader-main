// The image pipeline on inputs built here with sharp and SVG strings, so there are no fixture files.

import { describe, expect, jest, mock, spyOn, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import * as drawings from '../../../src/lib/images/drawings';
import { ICON_SIZE, MAX_ANIMATION_TOTAL_PIXELS, prepareFullImage, prepareIcon, prepareThumbnail } from '../../../src/lib/images/process';
import { httpErrorFrom } from '../../helpers/errors';

// A PNG of one solid colour.
async function solidPng(width: number, height: number, color = '#c03030'): Promise<Buffer> {
    return sharp({ create: { width, height, channels: 4, background: color } })
        .png()
        .toBuffer();
}

// An SVG of the given size around some markup.
function svg(width: number, height: number, body: string): Buffer {
    return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${body}</svg>`);
}

// An animation of `frames` solid frames, saved as WebP or GIF. The colours alternate: encoders merge identical frames.
async function animation(frames: number, width: number, height: number, format: 'webp' | 'gif' = 'webp'): Promise<Buffer> {
    const colors = [await solidPng(width, height), await solidPng(width, height, '#3030c0')];
    const joined = sharp(
        Array.from({ length: frames }, (_, i) => colors[i % 2]!),
        { join: { animated: true } },
    );

    return format === 'gif' ? joined.gif().toBuffer() : joined.webp().toBuffer();
}

// An ICO file: a 6-byte header, one 16-byte directory entry per entry, then the frames' bytes.
function ico(entries: { width: number; height: number; frame: Uint8Array }[], frameIndexes = entries.map((_, i) => i)): Buffer {
    const header = Buffer.alloc(6 + frameIndexes.length * 16);
    const frameOffsets: number[] = [];
    let offset = header.length;

    for (const entry of entries) {
        frameOffsets.push(offset);
        offset += entry.frame.length;
    }

    header.writeUInt16LE(1, 2);
    header.writeUInt16LE(frameIndexes.length, 4);
    frameIndexes.forEach((index, i) => {
        const entry = entries[index]!;
        const at = 6 + i * 16;

        header[at] = entry.width;
        header[at + 1] = entry.height;
        header.writeUInt16LE(1, at + 4);
        header.writeUInt16LE(32, at + 6);
        header.writeUInt32LE(entry.frame.length, at + 8);
        header.writeUInt32LE(frameOffsets[index]!, at + 12);
    });

    return Buffer.concat([header, ...entries.map((entry) => entry.frame)]);
}

// An ICO-style BMP frame: a 40-byte header with double height, 32-bit BGRA rows bottom-up, then a 1-bit AND mask.
function bmpFrame(size: number): Buffer {
    const header = Buffer.alloc(40);
    const pixels = Buffer.alloc(size * size * 4);
    const maskRowBytes = Math.ceil(size / 32) * 4;

    header.writeUInt32LE(40, 0);
    header.writeInt32LE(size, 4);
    header.writeInt32LE(size * 2, 8);
    header.writeUInt16LE(1, 12);
    header.writeUInt16LE(32, 14);

    for (let i = 0; i < pixels.length; i += 4)
        pixels.set([0x30, 0x30, 0xc0, 0xff], i);

    return Buffer.concat([header, pixels, Buffer.alloc(maskRowBytes * size)]);
}

// A long GIF built cheaply: a 2-frame GIF from sharp, with its two frames' blocks repeated `frames` times.
async function repeatedGif(width: number, height: number, frames: number): Promise<Buffer> {
    const gif = await animation(2, width, height, 'gif');
    const tableSize = gif[10]! & 0x80 ? 3 * 2 ** ((gif[10]! & 0x07) + 1) : 0;
    const head: Buffer[] = [];
    const frameBlocks: Buffer[] = [];
    let pending: Buffer[] = [];
    let at = 13 + tableSize;

    // Walks the blocks: an extension or an image descriptor, each followed by length-prefixed sub-blocks.
    while (gif[at] !== 0x3b) {
        const blockStart = at;
        const isImage = gif[at] === 0x2c;

        at += isImage ? 10 + (gif[at + 9]! & 0x80 ? 3 * 2 ** ((gif[at + 9]! & 0x07) + 1) : 0) + 1 : 2;

        while (gif[at] !== 0)
            at += gif[at]! + 1;

        at++;

        const block = gif.subarray(blockStart, at);

        if (isImage) {
            frameBlocks.push(Buffer.concat([...pending, block]));
            pending = [];
        } else if (gif[blockStart + 1] === 0xf9) {
            pending.push(block);
        } else {
            head.push(block);
        }
    }

    const repeated = Array.from({ length: frames }, (_, i) => frameBlocks[i % 2]!);

    return Buffer.concat([gif.subarray(0, 13 + tableSize), ...head, ...repeated, Buffer.from([0x3b])]);
}

// The RGBA of one pixel.
async function pixelAt(image: Buffer, x: number, y: number): Promise<number[]> {
    const { data, info } = await sharp(image).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const at = (y * info.width + x) * 4;

    return [...data.subarray(at, at + 4)];
}

// A size×size PNG drawn from SVG markup: a raster input, so it takes the raster path (an SVG is drawn large instead).
function svgPng(size: number, body: string): Promise<Buffer> {
    return sharp(svg(size, size, body)).png().toBuffer();
}

// The icon's bytes, failing the test when it was refused.
async function iconBytes(source: Uint8Array): Promise<Buffer> {
    const icon = await prepareIcon(source);

    expect(icon).not.toBeNull();

    return icon!.bytes;
}

describe('prepareIcon', () => {
    test('a solid 180×180 square fills the frame', async () => {
        const bytes = await iconBytes(await solidPng(180, 180));

        expect(await sharp(bytes).metadata()).toMatchObject({ width: ICON_SIZE, height: ICON_SIZE });
        expect((await pixelAt(bytes, 1, 1))[3]).toBe(255);
    });

    test('a rounded-corner square still fills the frame', async () => {
        const bytes = await iconBytes(svg(180, 180, '<rect width="180" height="180" rx="32" fill="#c03030"/>'));

        expect((await pixelAt(bytes, 48, 1))[3]).toBe(255);
    });

    test('a transparent mark gets a margin', async () => {
        const star = '<polygon points="90,0 111,63 180,63 124,102 146,170 90,130 34,170 56,102 0,63 69,63" fill="#c03030"/>';
        const bytes = await iconBytes(svg(180, 180, star));

        expect(await sharp(bytes).metadata()).toMatchObject({ width: ICON_SIZE, height: ICON_SIZE });
        expect((await pixelAt(bytes, 4, 4))[3]).toBe(0);
        expect((await pixelAt(bytes, 48, 48))[3]).toBeGreaterThan(0);
    });

    test('a small white mark on transparency goes on ink', async () => {
        const bytes = await iconBytes(svg(180, 180, '<circle cx="90" cy="90" r="45" fill="#ffffff"/>'));

        expect(await pixelAt(bytes, 1, 1)).toEqual([0x0a, 0x0a, 0x0a, 255]);
    });

    test('a white disc with its own logo on it stays on paper', async () => {
        const bytes = await iconBytes(svg(180, 180, '<circle cx="90" cy="90" r="90" fill="#ffffff"/><rect x="60" y="60" width="60" height="60" fill="#c03030"/>'));

        expect((await pixelAt(bytes, 1, 1))[3]).toBe(0);
    });

    test('a plain white disc still goes on ink', async () => {
        const bytes = await iconBytes(svg(180, 180, '<circle cx="90" cy="90" r="90" fill="#ffffff"/>'));

        expect(await pixelAt(bytes, 1, 1)).toEqual([0x0a, 0x0a, 0x0a, 255]);
    });

    test('a small white mark with a colored accent still goes on ink', async () => {
        const bytes = await iconBytes(svg(180, 180, '<rect x="30" y="60" width="120" height="60" fill="#ffffff"/><circle cx="135" cy="105" r="15" fill="#c03030"/>'));

        expect(await pixelAt(bytes, 1, 1)).toEqual([0x0a, 0x0a, 0x0a, 255]);
    });

    test('a dark mark on transparency stays on paper', async () => {
        const bytes = await iconBytes(svg(180, 180, '<circle cx="90" cy="90" r="45" fill="#000000"/>'));

        expect((await pixelAt(bytes, 1, 1))[3]).toBe(0);
    });

    test('a 16×16 favicon is accepted and enlarged with hard pixel edges, not blurred', async () => {
        // Left half black, right half white: a smooth enlargement would leave grey beside the edge at x = 48.
        const halves = await sharp({ create: { width: 16, height: 16, channels: 4, background: '#ffffff' } })
            .composite([{ input: await solidPng(8, 16, '#000000'), left: 0, top: 0 }])
            .png()
            .toBuffer();
        const bytes = await iconBytes(halves);

        expect(await sharp(bytes).metadata()).toMatchObject({ width: ICON_SIZE, height: ICON_SIZE });
        expect((await pixelAt(bytes, 47, 48))[0]).toBeLessThan(40);
        expect((await pixelAt(bytes, 48, 48))[0]).toBeGreaterThan(215);
    });

    test('a 16×16 transparent mark still sits inside the margin', async () => {
        const bytes = await iconBytes(await svgPng(16, '<circle cx="8" cy="8" r="6" fill="#c03030"/>'));

        expect((await pixelAt(bytes, 4, 4))[3]).toBe(0);
        expect((await pixelAt(bytes, 48, 48))[3]).toBeGreaterThan(0);
    });

    test('a 16×16 transparent mark is enlarged by a whole number (4×), so every source pixel is the same size', async () => {
        // A 14×14 red square inside a transparent 1 px border: not solid, so it sits inside the margin.
        const bordered = await sharp({ create: { width: 16, height: 16, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
            .composite([{ input: await solidPng(14, 14), left: 1, top: 1 }])
            .png()
            .toBuffer();
        const bytes = await iconBytes(bordered);
        const icon = await prepareIcon(bordered);

        // 16 × 4 = 64 px, centred: the border is x 16–19, the square starts at x 20. An uneven 74 px scale starts it at 15.
        expect((await pixelAt(bytes, 18, 48))[3]).toBeLessThan(30);
        expect((await pixelAt(bytes, 21, 48))[3]).toBeGreaterThan(220);
        expect(icon?.side).toBe(16);
    });

    test('tells how large the icon file is: its shorter side, and no limit for an SVG', async () => {
        expect((await prepareIcon(await solidPng(100, 64)))?.side).toBe(64);
        expect((await prepareIcon(svg(24, 24, '<circle cx="12" cy="12" r="10"/>')))?.side).toBe(Infinity);
    });

    test('a blank white square is refused, as a stand-in for a missing icon', async () => {
        expect(await prepareIcon(await solidPng(100, 100, '#ffffff'))).toBeNull();
    });

    test('a white square with a small black mark is kept: something is drawn on it', async () => {
        const bytes = await iconBytes(await svgPng(180, '<rect width="180" height="180" fill="#ffffff"/><rect x="83" y="83" width="14" height="14"/>'));

        expect((await pixelAt(bytes, 48, 48))[0]).toBeLessThan(60);
    });

    test('a blank white square with rounded corners is refused', async () => {
        expect(await prepareIcon(await svgPng(180, '<rect width="180" height="180" rx="32" fill="#ffffff"/>'))).toBeNull();
    });

    test('an icon under 16×16 is refused', async () => {
        expect(await prepareIcon(await solidPng(15, 15))).toBeNull();
    });

    test('an icon with nothing visible in it is refused', async () => {
        expect(await prepareIcon(await solidPng(64, 64, 'transparent'))).toBeNull();
        expect(await prepareIcon(svg(64, 64, '<rect width="64" height="64" fill="none"/>'))).toBeNull();
    });

    test('a shape wider than 2:1 is refused', async () => {
        expect(await prepareIcon(await solidPng(600, 150))).toBeNull();
        expect(await sharp(await iconBytes(await solidPng(200, 120))).metadata()).toMatchObject({ width: ICON_SIZE, height: ICON_SIZE });
    });

    test('a 24×24 viewBox-only SVG icon is accepted', async () => {
        const source = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/></svg>');
        const meta = await sharp(await iconBytes(source)).metadata();

        expect(meta).toMatchObject({ format: 'webp', width: ICON_SIZE, height: ICON_SIZE });
    });

    test('an SVG cannot read local files', async () => {
        const folder = mkdtempSync(join(tmpdir(), 'frontpage-svg-'));
        const picture = join(folder, 'red.png');

        try {
            writeFileSync(picture, await solidPng(64, 64));

            // Read, it would be a red square; nothing drawn is no icon.
            expect(await prepareIcon(svg(64, 64, `<image href="file://${picture}" width="64" height="64"/>`))).toBeNull();
            expect(await prepareIcon(await solidPng(64, 64))).not.toBeNull();
        } finally {
            rmSync(folder, { recursive: true });
        }
    });

    test('an SVG with a picture inside is refused: the picture would skip the pixel cap', async () => {
        const inner = (await solidPng(64, 64)).toString('base64');

        expect(await prepareIcon(svg(64, 64, `<image href="data:image/png;base64,${inner}" width="64" height="64"/>`))).toBeNull();
    });

    test('a logo with a long licence before its root is drawn', async () => {
        const logo = Buffer.concat([Buffer.from(`<?xml version="1.0"?><!-- ${'Licensed to anybody. '.repeat(100)}-->`), svg(180, 180, '<rect width="180" height="180" fill="#c03030"/>')]);

        expect((await sharp(await iconBytes(logo)).metadata()).format).toBe('webp');
        expect((await sharp(await prepareThumbnail(logo)).metadata()).width).toBe(180);
    });

    test('an SVG with a script is rasterised', async () => {
        const body = '<script>alert(1)</script><rect width="180" height="180" fill="#c03030"/>';

        expect((await sharp(await iconBytes(svg(180, 180, body))).metadata()).format).toBe('webp');
    });

    test('an ICO uses its largest frame', async () => {
        const source = ico([
            { width: 16, height: 16, frame: await solidPng(16, 16) },
            { width: 64, height: 64, frame: await solidPng(64, 64) },
            { width: 32, height: 32, frame: await solidPng(32, 32) },
        ]);

        expect((await prepareIcon(source))?.side).toBe(64);
    });

    test('an ICO width byte of 0 means 256', async () => {
        // Taken for 0, the 256 px frame would lose to the 32 px one.
        const source = ico([
            { width: 32, height: 32, frame: bmpFrame(32) },
            { width: 0, height: 0, frame: bmpFrame(256) },
        ]);

        expect((await prepareIcon(source))?.side).toBe(256);
    });

    test('an ICO with thousands of entries reads at most 16', async () => {
        const frames = [{ width: 16, height: 16, frame: await solidPng(16, 16) }, { width: 64, height: 64, frame: await solidPng(64, 64) }];
        // 2,000 entries: the small frame each time, but for one place.
        const sizeWithLargeAt = async (place: number) => {
            const entries = Array.from({ length: 2000 }, (_, index) => (index + 1 === place ? 1 : 0));

            return (await prepareIcon(ico(frames, entries)))?.side;
        };

        expect(await sizeWithLargeAt(16)).toBe(64);
        expect(await sizeWithLargeAt(17)).toBe(16);
    });

    test('a BMP frame in an ICO is decoded', async () => {
        const source = ico([{ width: 32, height: 32, frame: bmpFrame(32) }]);

        expect(await sharp(await iconBytes(source)).metadata()).toMatchObject({ width: ICON_SIZE, height: ICON_SIZE });
    });

    test('a BMP frame that is larger than its entry says is refused by its real size', async () => {
        // 2,100 × 2,100 is over the 4 million pixels an icon may have.
        expect(await prepareIcon(ico([{ width: 32, height: 32, frame: bmpFrame(2_100) }]))).toBeNull();
    });

    test('a BMP frame is refused past any size an ICO file can name, before it is decoded in this process', async () => {
        const source = ico([{ width: 0, height: 0, frame: bmpFrame(600) }]);

        expect(await prepareIcon(source)).toBeNull();
        expect(await httpErrorFrom(prepareThumbnail(source))).toMatchObject({ status: 422, code: 'not_an_image' });
    });

    test("returns null for bytes that aren't an image", async () => {
        expect(await prepareIcon(Buffer.from('<html>'))).toBeNull();
    });

    test('returns null above the icon pixel cap', async () => {
        expect(await prepareIcon(svg(20000, 20000, '<rect width="20000" height="20000" fill="#c03030"/>'))).toBeNull();
    });

    test('the hash is stable', async () => {
        const source = await solidPng(180, 180);
        const first = await prepareIcon(source);
        const second = await prepareIcon(source);

        expect(first?.hash).toMatch(/^[0-9a-f]{16}$/);
        expect(second?.hash).toBe(first!.hash);
    });
});

describe('prepareThumbnail', () => {
    test('shrinks to 640 wide and keeps the ratio', async () => {
        const meta = await sharp(await prepareThumbnail(await solidPng(2000, 1000))).metadata();

        expect(meta).toMatchObject({ format: 'webp', width: 640, height: 320 });
    });

    test('never enlarges', async () => {
        expect(await sharp(await prepareThumbnail(await solidPng(300, 200))).metadata()).toMatchObject({ width: 300, height: 200 });
    });

    test('takes the first frame of an animation', async () => {
        const meta = await sharp(await prepareThumbnail(await animation(2, 64, 64)), { animated: true }).metadata();

        expect(meta.pages ?? 1).toBe(1);
    });

    test('refuses a frame over 40 million pixels, however small the file', async () => {
        const source = svg(8_000, 6_000, '<rect width="8000" height="6000" fill="#c03030"/>');

        expect(await httpErrorFrom(prepareThumbnail(source))).toMatchObject({ status: 422, code: 'not_an_image' });
        expect(await httpErrorFrom(prepareFullImage(source))).toMatchObject({ status: 422, code: 'not_an_image' });
    });

    test('refuses a picture wider than any real one, whose rows would fill the memory, but not a very long one', async () => {
        expect(await httpErrorFrom(prepareThumbnail(await solidPng(16_384, 2)))).toMatchObject({ status: 422, code: 'not_an_image' });
        expect(await httpErrorFrom(prepareFullImage(await solidPng(16_384, 2)))).toMatchObject({ status: 422, code: 'not_an_image' });
        expect(await httpErrorFrom(prepareThumbnail(ico([{ width: 0, height: 0, frame: await solidPng(16_384, 2) }])))).toMatchObject({ status: 422, code: 'not_an_image' });
        expect((await sharp(await prepareThumbnail(await solidPng(16_383, 200))).metadata()).width).toBe(640);
        expect((await sharp(await prepareThumbnail(await solidPng(800, 18_000))).metadata()).width).toBe(640);
    });

    test('refuses an AVIF over 16 million pixels: decoding it takes four times the memory of other formats', async () => {
        const avif = async (side: number) => sharp({ create: { width: side, height: side, channels: 3, background: '#c03030' } }).avif({ effort: 0 }).toBuffer();

        expect(await httpErrorFrom(prepareThumbnail(await avif(4_001)))).toMatchObject({ status: 422, code: 'not_an_image' });
        expect((await sharp(await prepareThumbnail(await avif(1_000))).metadata()).width).toBe(640);
    });

    test('a drawing that takes too long is refused, as an icon too', async () => {
        jest.useFakeTimers();

        try {
            // Seconds of work in half a kilobyte: every mask is drawn over the whole picture.
            const slow = svg(6_000, 6_000, '<mask id="m"><rect width="6000" height="6000" fill="#fff"/></mask>' + '<rect width="6000" height="6000" mask="url(#m)"/>'.repeat(100));
            const refused = httpErrorFrom(prepareThumbnail(slow));

            await Promise.resolve();
            jest.advanceTimersByTime(5_000);
            expect(await refused).toMatchObject({ status: 422, code: 'not_an_image' });

            // The same behind a long comment, which hides that it is a drawing.
            const hidden = httpErrorFrom(prepareThumbnail(Buffer.concat([Buffer.from(`<!--${'x'.repeat(20_000)}-->`), slow])));

            await Promise.resolve();
            jest.advanceTimersByTime(5_000);
            expect(await hidden).toMatchObject({ status: 422, code: 'not_an_image' });

            const icon = prepareIcon(svg(1_500, 1_500, '<circle cx="750" cy="750" r="700" opacity=".5"/>'.repeat(20_000)));

            await Promise.resolve();
            jest.advanceTimersByTime(5_000);
            expect(await icon).toBeNull();
        } finally {
            jest.useRealTimers();
        }
    });

    // The caller remembers a file that isn't an image for an hour, and takes a feed's stored icon away.
    test('when the drawing process itself fails, it isn’t the file that is blamed', async () => {
        const failure = new Error('The side process ended by itself (SIGKILL)');

        spyOn(drawings, 'draw').mockRejectedValue(failure);

        try {
            await expect(prepareThumbnail(svg(10, 10, ''))).rejects.toBe(failure);
            await expect(prepareIcon(svg(10, 10, ''))).rejects.toBe(failure);
        } finally {
            mock.restore();
        }
    });

    // In a process of its own, so its memory is all this file's. Opened, the picture inside takes about 1.5 GB.
    test('a huge picture inside a small SVG is refused before it takes any memory', async () => {
        const script = `
            const { default: sharp } = await import('sharp');
            const { prepareThumbnail, prepareIcon } = await import(${JSON.stringify(import.meta.resolve('../../../src/lib/images/process'))});
            const png = await sharp({ create: { width: 11000, height: 11000, channels: 3, background: '#c03030' } }).png().toBuffer();
            const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><image width="64" height="64" href="data:image/png;base64,' + png.toString('base64') + '"/></svg>');
            const before = process.resourceUsage().maxRSS;
            const code = await prepareThumbnail(svg).then(() => 'drawn', (err) => err.code);
            const icon = await prepareIcon(svg);
            console.log(JSON.stringify({ code, icon, grewMb: Math.round((process.resourceUsage().maxRSS - before) / 1024) }));`;
        const child = Bun.spawnSync([process.execPath, '--no-env-file', '-e', script], { cwd: import.meta.dir });
        const { grewMb, ...answers } = JSON.parse(child.stdout.toString()) as { code: string; icon: null; grewMb: number };

        expect(answers).toEqual({ code: 'not_an_image', icon: null });
        expect(grewMb).toBeLessThan(100);
    }, 20_000);

    test('throws not_an_image for garbage', async () => {
        expect(await httpErrorFrom(prepareThumbnail(Buffer.from('<html>')))).toMatchObject({ status: 422, code: 'not_an_image' });
    });
});

describe('prepareFullImage', () => {
    test('shrinks to 1600 wide', async () => {
        expect(await sharp(await prepareFullImage(await solidPng(3200, 1000))).metadata()).toMatchObject({ width: 1600, height: 500 });
    });

    test('keeps animation', async () => {
        const meta = await sharp(await prepareFullImage(await animation(2, 64, 64)), { animated: true }).metadata();

        expect(meta.pages).toBe(2);
    });

    test("an ordinary long GIF isn't refused", async () => {
        const meta = await sharp(await prepareFullImage(await animation(90, 800, 600, 'gif')), { animated: true }).metadata();

        expect(meta).toMatchObject({ width: 800, pages: 90 });
    }, 30_000);

    test('an animation over the total pixel cap keeps only the first frame', async () => {
        const source = await repeatedGif(5000, 1000, 90);

        expect(5000 * 1000 * 90).toBeGreaterThan(MAX_ANIMATION_TOTAL_PIXELS);
        expect(await sharp(source, { animated: true, limitInputPixels: false }).metadata()).toMatchObject({ width: 5000, pageHeight: 1000, pages: 90 });

        const meta = await sharp(await prepareFullImage(source), { animated: true }).metadata();

        expect(meta.pages ?? 1).toBe(1);
    });

    test('more than 100 frames keeps only the first', async () => {
        const meta = await sharp(await prepareFullImage(await animation(101, 32, 32)), { animated: true }).metadata();

        expect(meta.pages ?? 1).toBe(1);
    });
});

describe('processing time', () => {
    test('every step that draws is given a 10 second limit: one for a thumbnail, three for an icon', async () => {
        const timeout = spyOn(sharp.prototype, 'timeout');
        // Not solid, so it is measured, drawn and set in its frame.
        const mark = await svgPng(64, '<circle cx="32" cy="32" r="20" fill="#c03030"/>');

        try {
            await prepareThumbnail(mark);
            expect(timeout.mock.calls).toEqual([[{ seconds: 10 }]]);
            timeout.mockClear();
            expect(await prepareIcon(mark)).not.toBeNull();
            expect(timeout.mock.calls).toEqual([[{ seconds: 10 }], [{ seconds: 10 }], [{ seconds: 10 }]]);
        } finally {
            timeout.mockRestore();
        }
    });

    test('a run that hits the limit is not_an_image (thumbnail) or null (icon)', async () => {
        const source = await solidPng(200, 200);
        const toBuffer = spyOn(sharp.prototype, 'toBuffer').mockRejectedValue(new Error('timeout: processing took more than 10 seconds'));

        try {
            expect(await httpErrorFrom(prepareThumbnail(source))).toMatchObject({ status: 422, code: 'not_an_image' });
            expect(await prepareIcon(source)).toBeNull();
        } finally {
            toBuffer.mockRestore();
        }
    });
});
