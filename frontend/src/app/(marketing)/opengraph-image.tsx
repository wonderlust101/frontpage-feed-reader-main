// The share card for /: the logo and the labelled headline on the page ground, drawn once at build. next/og reads
// neither Tailwind nor the light-dark tokens, so its colours are the light theme's hex values.

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';

export const alt = 'Frontpage: everything you follow, on one page';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const INK = '#0a0a0a';

// Read once when the module loads, at build (outside any request, so the image stays static); a missing font fails the
// build rather than drawing the card in a fallback face.
const font = await readFile(join(process.cwd(), 'src/app/(marketing)/_assets/bricolage-grotesque-bold.ttf'));

function Label({ text, color, tilt }: { text: string; color: string; tilt: number }) {
    return (
        <span
            style={{
                display: 'flex',
                margin: '0 0 0 28px',
                padding: '0 20px 10px',
                border: `6px solid ${INK}`,
                borderRadius: 26,
                background: color,
                boxShadow: `8px 8px 0 ${INK}`,
                transform: `rotate(${tilt}deg)`,
            }}
        >
            {text}
        </span>
    );
}

export default function OpengraphImage() {
    return new ImageResponse(
        <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', padding: '56px 72px', background: '#efefef', color: INK, fontFamily: 'Bricolage' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, fontSize: 44, letterSpacing: '-0.03em' }}>
                <svg width="56" height="56" viewBox="0 0 32 32">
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
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flex: 1, fontSize: 124, lineHeight: 1, letterSpacing: '-0.04em' }}>
                <span style={{ display: 'flex' }}>Everything</span>
                <span style={{ display: 'flex', alignItems: 'center', marginTop: 18 }}>
                    you
                    <Label text="follow," color="#04acfb" tilt={-3} />
                </span>
                <span style={{ display: 'flex', alignItems: 'center', marginTop: 22 }}>
                    on
                    <Label text="one page." color="#63de44" tilt={2} />
                </span>
            </div>
        </div>,
        { ...size, fonts: [{ name: 'Bricolage', data: font, weight: 700, style: 'normal' }] },
    );
}
