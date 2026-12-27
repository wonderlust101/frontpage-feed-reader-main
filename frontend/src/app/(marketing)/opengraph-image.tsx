// The share card for /: the top of the page (hero.tsx) without its date, drawn once at build. next/og reads neither
// Tailwind nor the light-dark tokens, so its colours are the light theme's hex values.

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';

export const alt = 'Frontpage: All the News You Asked For';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const INK = '#0a0a0a';

// Read once when the module loads, at build (outside any request, so the image stays static); a missing font fails the
// build rather than drawing the card in a fallback face.
const font = await readFile(join(process.cwd(), 'src/app/(marketing)/_assets/bricolage-grotesque-bold.ttf'));

export default function OpengraphImage() {
    return new ImageResponse(
        <div
            style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                width: '100%',
                height: '100%',
                padding: '0 64px',
                background: '#efefef',
                color: INK,
                fontFamily: 'Bricolage',
            }}
        >
            <div style={{ display: 'flex', alignItems: 'center', gap: 27, fontSize: 184, lineHeight: 1, letterSpacing: '-0.045em' }}>
                <svg width="158" height="158" viewBox="0 0 32 32">
                    <rect width="32" height="32" rx="7" fill="#ffd000" />
                    <g fill={INK}>
                        <rect x="8" y="7" width="5" height="18" rx="1" />
                        <rect x="8" y="7" width="16" height="5" rx="2.5" />
                        <rect x="8" y="14.5" width="10" height="5" rx="2.5" />
                        <circle cx="22.5" cy="17" r="2.5" />
                    </g>
                </svg>
                Frontpage
            </div>
            <div style={{ display: 'flex', justifyContent: 'center', width: '100%', marginTop: 44, padding: '14px 0', borderTop: `10px solid ${INK}`, borderBottom: `4px solid ${INK}`, fontSize: 34 }}>
                Your Blogs, Newsletters and News Sites
            </div>
            <div style={{ display: 'flex', marginTop: 44, fontSize: 80, lineHeight: 1.05, letterSpacing: '-0.03em' }}>All the News You Asked For.</div>
        </div>,
        { ...size, fonts: [{ name: 'Bricolage', data: font, weight: 700, style: 'normal' }] },
    );
}
