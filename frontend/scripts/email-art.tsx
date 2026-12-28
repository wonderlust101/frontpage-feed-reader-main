// Draws the email art (the sticker band per email and the footer's mark) into public/brand/email/.
// Run: bun run email:art. Emails already sent load these files forever, so a file's meaning never changes in place:
// new sticker wording gets a new file name (band-reset-2.png), and the backend's EmailArt names it.

import { mkdirSync, writeFileSync } from 'node:fs';
import { BookmarkCheck, CircleDot, Hand, Hash, KeyRound, type LucideIcon, Rss, ShieldCheck } from 'lucide-react';
import { ImageResponse } from 'next/og';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const LEMON = '#ffd000';
const INK = '#0a0a0a';
const PAPER = '#f7f7f2';
const OUT_DIR = new URL('../public/brand/email/', import.meta.url);

// The band is laid out on a 1200 x 320 grid and drawn 1.25x bigger, so it stays sharp on 2x screens at the sheet's
// 680 wide (same shape as before, so emails already sent still fit). The footer mark shows at 32 x 32, drawn at 3x.
const BAND_GRID = { width: 1200, height: 320 };
const BAND_SCALE = 1.25;
const BAND = { width: BAND_GRID.width * BAND_SCALE, height: BAND_GRID.height * BAND_SCALE };
const MARK = { width: 96, height: 96 };

// A notice that may be bad news (the password changed, the account deleted) gets a calm band: no run-off shapes, a
// neutral disc, so the Lemon never cheers beside a possible break-in (the app's auth panels follow the same rule).
// The disc carries an icon, like the app's pill stickers.
const BANDS = [
    { file: 'band-code.png', sticker: 'Your code', field: '#63de44', icon: Hash, calm: false },
    { file: 'band-reset.png', sticker: 'Reset link', field: '#04acfb', icon: KeyRound, calm: false },
    { file: 'band-changed.png', sticker: 'Heads-up', field: '#e2e2e2', icon: ShieldCheck, calm: true },
    { file: 'band-deleted.png', sticker: 'Goodbye', field: '#e2e2e2', icon: Hand, calm: true },
];

interface ShapeProps {
    color: string;
    left: number;
    top: number;
    size: number;
    radius: number | string;
    rotate?: number;
    // The app's stickers name things Frontpage does (feeds, saved items, unread); a run-off shape stays plain.
    icon?: LucideIcon;
}

// The logo mark's geometry and variants, as in components/brand/logo.tsx (32-unit grid): ink on Lemon, Lemon elsewhere.
function Mark({ size, variant }: { size: number; variant: 'lemon' | 'ink' }) {
    const [tile, glyph] = variant === 'ink' ? [INK, LEMON] : [LEMON, INK];

    return (
        <svg width={size} height={size} viewBox="0 0 32 32">
            <rect width="32" height="32" rx="7" fill={tile} />
            <rect x="8" y="7" width="5" height="18" rx="1" fill={glyph} />
            <rect x="8" y="7" width="16" height="5" rx="2.5" fill={glyph} />
            <rect x="8" y="14.5" width="10" height="5" rx="2.5" fill={glyph} />
            <circle cx="22.5" cy="17" r="2.5" fill={glyph} />
        </svg>
    );
}

// Lucide's components use React context, which the image renderer doesn't run, so each icon goes in as an SVG image.
function glyph(Icon: LucideIcon, size: number, strokeWidth: number) {
    const svg = renderToStaticMarkup(<Icon size={size} color={INK} strokeWidth={strokeWidth} />);

    // eslint-disable-next-line @next/next/no-img-element -- drawn into a PNG by next/og, never served to a browser
    return <img src={`data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`} width={size} height={size} alt="" />;
}

// Band sizes are written on the 1200 x 320 grid; u() scales one to the drawn size. (A CSS scale() on the band drops the mark's tile.)
const u = (n: number) => n * BAND_SCALE;

function Shape({ color, left, top, size, radius, rotate = 0, icon: Icon }: ShapeProps) {
    return (
        <div
            style={{
                position: 'absolute',
                left: u(left),
                top: u(top),
                width: u(size),
                height: u(size),
                background: color,
                border: `${u(6)}px solid ${INK}`,
                borderRadius: typeof radius === 'number' ? u(radius) : radius,
                transform: `rotate(${rotate}deg)`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
            }}
        >
            {Icon && glyph(Icon, u(size * 0.5), 2.25)}
        </div>
    );
}

function Band({ sticker, field, icon: Icon, calm }: { sticker: string; field: string; icon: LucideIcon; calm: boolean }) {
    return (
        <div style={{ position: 'relative', display: 'flex', width: BAND.width, height: BAND.height, background: LEMON, fontFamily: 'Bricolage' }}>
            {!calm && <Shape color="#ff756e" left={1056} top={-44} size={140} radius="50%" icon={Rss} />}
            {!calm && <Shape color="#fd9305" left={940} top={52} size={80} radius={18} rotate={16} icon={BookmarkCheck} />}
            {!calm && <Shape color="#63de44" left={-36} top={240} size={112} radius="50%" />}
            {!calm && <Shape color="#c085fe" left={428} top={244} size={68} radius={18} rotate={-12} icon={CircleDot} />}
            <div style={{ position: 'absolute', left: u(64), top: u(64), display: 'flex', alignItems: 'center', gap: u(24) }}>
                <Mark size={u(104)} variant="ink" />
                <div style={{ fontSize: u(100), letterSpacing: '-0.045em', color: INK, lineHeight: 1 }}>Frontpage</div>
            </div>
            <div
                style={{
                    position: 'absolute',
                    left: u(600),
                    top: u(196),
                    display: 'flex',
                    alignItems: 'center',
                    gap: u(20),
                    padding: `${u(12)}px ${u(36)}px ${u(12)}px ${u(12)}px`,
                    background: PAPER,
                    border: `${u(7)}px solid ${INK}`,
                    borderRadius: 999,
                    fontSize: u(54),
                    color: INK,
                    transform: 'rotate(-5deg)',
                }}
            >
                <div
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: u(60),
                        height: u(60),
                        borderRadius: '50%',
                        background: field,
                        border: `${u(5)}px solid ${INK}`,
                    }}
                >
                    {glyph(Icon, u(30), 2.5)}
                </div>
                {sticker}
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
    await draw(band.file, <Band sticker={band.sticker} field={band.field} icon={band.icon} calm={band.calm} />, BAND, font);

await draw('mark.png', <Mark size={MARK.width} variant="ink" />, MARK, font);
