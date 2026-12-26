'use client';

import { useLayoutEffect, useRef } from 'react';
import { InitialsDecal } from '../../_components/initials-decal';
import { peelOff, pressOn } from '../_lib/sticker-motion';

interface NameStickerProps {
    initials: string;
    // The initials a save just replaced: their sticker peels off as the new one is pressed on.
    replaced?: string | null;
}

export function NameSticker({ initials, replaced = null }: NameStickerProps) {
    const face = useRef<HTMLSpanElement>(null);
    const oldFace = useRef<HTMLSpanElement>(null);

    useLayoutEffect(() => {
        if (replaced === null || !face.current || !oldFace.current)
            return;

        peelOff(oldFace.current);
        pressOn(face.current);
    }, [replaced]);

    return (
        <span aria-hidden="true" className="name-sticker">
            <span className="name-sticker-slot" />
            <span ref={face} data-sticker className="name-sticker-face">
                <InitialsDecal initials={initials} />
            </span>
            {replaced !== null && (
                <span ref={oldFace} className="name-sticker-face" data-old>
                    <InitialsDecal initials={replaced} />
                </span>
            )}
        </span>
    );
}
