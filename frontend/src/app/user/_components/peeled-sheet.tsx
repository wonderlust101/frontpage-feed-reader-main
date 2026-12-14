// A calm empty state's "peeled sticker sheet": dashed die-cut outlines in the meta grey where stickers were, and the
// state's one sticker left. Beside the text on a wide empty area; under 47.5rem a short band above it. Decoration only.

import { Stickers, type Sticker } from '@/components/brand/stickers';
import type { IconName } from '@/components/ui/icon';

interface PeeledSheetProps {
    field: string;
    icon: IconName;
}

interface Outline {
    size: [string, string];
    radius: string;
    x: string;
    y: string;
    tilt: number;
}

const WIDE: Outline[] = [
    { size: ['9.375rem', '9.375rem'], radius: '50%', x: '68%', y: '2.875rem', tilt: 0 },
    { size: ['6.5rem', '6.5rem'], radius: '1rem', x: '85%', y: '1.875rem', tilt: 8 },
    { size: ['10.625rem', '2.75rem'], radius: '9999px', x: '73%', y: '14.125rem', tilt: -6 },
    { size: ['5.25rem', '5.25rem'], radius: '50%', x: '90%', y: '11rem', tilt: 0 },
];

const NARROW: Outline[] = [
    { size: ['3.5rem', '3.5rem'], radius: '50%', x: '62%', y: '0.5rem', tilt: 0 },
    { size: ['2.75rem', '2.75rem'], radius: '0.625rem', x: '80%', y: '0.25rem', tilt: 8 },
];

function Outlines({ outlines }: { outlines: Outline[] }) {
    return outlines.map((outline) => (
        <span
            key={`${outline.x}-${outline.y}`}
            className="absolute animate-[fade-in_240ms_var(--ease-out)_backwards] border-[1.5px] border-dashed border-meta"
            style={{ left: outline.x, top: outline.y, width: outline.size[0], height: outline.size[1], borderRadius: outline.radius, rotate: `${outline.tilt}deg` }}
        />
    ));
}

export function PeeledSheet({ field, icon }: PeeledSheetProps) {
    const sticker = (size: string, x: string, y: string): Sticker => ({ shape: 'circle', field, icon, size, x, y, tilt: -14, drift: ['-6px', '5px'] });

    return (
        <>
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden @max-[47.5rem]:hidden">
                <Outlines outlines={WIDE} />
                <Stickers stickers={[sticker('5.75rem', '84%', '12.5rem')]} className="stickers-arrive" />
            </div>
            <div aria-hidden="true" className="pointer-events-none relative h-24 overflow-hidden @min-[47.5rem]:hidden">
                <Outlines outlines={NARROW} />
                <Stickers stickers={[sticker('3rem', '84%', '1.875rem')]} className="stickers-arrive" />
            </div>
        </>
    );
}
