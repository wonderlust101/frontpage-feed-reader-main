// Draws the email art (the sticker band per email and the footer's peeled sheet) into public/brand/email/.
// Run: bun run email:art. Emails already sent load these files forever, so a file's meaning never changes in place:
// new sticker wording gets a new file name (band-reset-2.png), and the backend's EmailArt names it.

import { mkdirSync, writeFileSync } from 'node:fs';
import { ImageResponse } from 'next/og';
import type { ReactElement } from 'react';

const LEMON = '#ffd000';
const INK = '#0a0a0a';
const PAPER = '#f7f7f2';
const OUT_DIR = new URL('../public/brand/email/', import.meta.url);

// Drawn at 2x for sharp screens: the band shows at 600 x 160, the footer art at 92 x 52.
const BAND = { width: 1200, height: 320 };
const FOOTER = { width: 184, height: 104 };

const BANDS = [
    { file: 'band-code.png', sticker: 'Check your inbox', field: '#63de44' },
    { file: 'band-reset.png', sticker: 'Reset link', field: '#04acfb' },
    { file: 'band-changed.png', sticker: 'New password', field: '#0bdac9' },
];

interface ShapeProps {
    color: string;
    left: number;
    top: number;
    size: number;
    radius: number | string;
    rotate?: number;
    dashed?: boolean;
    width?: number;
}

// The logo mark's geometry and variants, as in components/brand/logo.tsx (32-unit grid): ink on Lemon, Lemon elsewhere.
function Mark({ size, variant, rotate = 0 }: { size: number; variant: 'lemon' | 'ink'; rotate?: number }) {
    const [tile, glyph] = variant === 'ink' ? [INK, LEMON] : [LEMON, INK];

    return (
        <svg width={size} height={size} viewBox="0 0 32 32" style={{ transform: `rotate(${rotate}deg)` }}>
            <rect width="32" height="32" rx="7" fill={tile} />
            <rect x="8" y="7" width="5" height="18" rx="1" fill={glyph} />
            <rect x="8" y="7" width="16" height="5" rx="2.5" fill={glyph} />
            <rect x="8" y="14.5" width="10" height="5" rx="2.5" fill={glyph} />
            <circle cx="22.5" cy="17" r="2.5" fill={glyph} />
        </svg>
    );
}

function Shape({ color, left, top, size, radius, rotate = 0, dashed = false, width = size }: ShapeProps) {
    return (
        <div
            style={{
                position: 'absolute',
                left,
                top,
                width,
                height: size,
                background: dashed ? 'transparent' : color,
                border: dashed ? `4px dashed ${color}` : `6px solid ${INK}`,
                borderRadius: radius,
                transform: `rotate(${rotate}deg)`,
            }}
        />
    );
}

function Band({ sticker, field }: { sticker: string; field: string }) {
    return (
        <div style={{ position: 'relative', display: 'flex', width: BAND.width, height: BAND.height, background: LEMON, fontFamily: 'Bricolage' }}>
            <Shape color="#ff756e" left={1056} top={-44} size={140} radius="50%" />
            <Shape color="#fd9305" left={940} top={52} size={80} radius={18} rotate={16} />
            <Shape color="#63de44" left={-36} top={240} size={112} radius="50%" />
            <Shape color="#c085fe" left={428} top={244} size={68} radius={18} rotate={-12} />
            <div style={{ position: 'absolute', left: 64, top: 64, display: 'flex', alignItems: 'center', gap: 24 }}>
                <Mark size={104} variant="ink" />
                <div style={{ fontSize: 100, letterSpacing: '-0.045em', color: INK, lineHeight: 1 }}>Frontpage</div>
            </div>
            <div
                style={{
                    position: 'absolute',
                    left: 600,
                    top: 196,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 20,
                    padding: '12px 36px 12px 12px',
                    background: PAPER,
                    border: `7px solid ${INK}`,
                    borderRadius: 999,
                    fontSize: 54,
                    color: INK,
                    transform: 'rotate(-5deg)',
                }}
            >
                <div style={{ width: 60, height: 60, borderRadius: '50%', background: field, border: `5px solid ${INK}` }} />
                {sticker}
            </div>
        </div>
    );
}

function FooterArt() {
    return (
        // Transparent, so it sits on the sheet in light and dark alike.
        <div style={{ position: 'relative', display: 'flex', width: FOOTER.width, height: FOOTER.height }}>
            <Shape color="#575757" left={4} top={12} size={80} radius="50%" dashed />
            <Shape color="#575757" left={96} top={4} size={44} width={76} radius={999} rotate={8} dashed />
            <Shape color="#575757" left={104} top={56} size={44} radius={10} rotate={-10} dashed />
            <div style={{ position: 'absolute', left: 20, top: 20, display: 'flex' }}>
                <Mark size={60} variant="lemon" rotate={-8} />
            </div>
        </div>
    );
}

// Google Fonts serves a TTF to a client that doesn't ask for WOFF2, which is what the renderer reads.
async function loadBricolage() {
    const css = await (await fetch('https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@800')).text();
    const url = css.match(/src: url\((.+?)\)/)?.[1];

    if (!url)
        throw new Error('Bricolage Grotesque: no font file in the Google Fonts response');

    return (await fetch(url)).arrayBuffer();
}

async function draw(file: string, element: ReactElement, size: { width: number; height: number }, font: ArrayBuffer) {
    const image = new ImageResponse(element, { ...size, fonts: [{ name: 'Bricolage', data: font, weight: 800 }] });
    const bytes = new Uint8Array(await image.arrayBuffer());

    writeFileSync(new URL(file, OUT_DIR), bytes);
    console.log(`${file}: ${(bytes.length / 1024).toFixed(1)} KB`);
}

const font = await loadBricolage();

mkdirSync(OUT_DIR, { recursive: true });

for (const band of BANDS)
    await draw(band.file, <Band sticker={band.sticker} field={band.field} />, BAND, font);

await draw('footer.png', <FooterArt />, FOOTER, font);
