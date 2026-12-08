'use client';

// A feed's icon filling its sticker or tile: an icon still on its way fades in, and a failed one shows the letter.

import { useState, type ReactNode } from 'react';

export function FeedIcon({ src, letter, loading = 'eager' }: { src: string; letter: ReactNode; loading?: 'lazy' | 'eager' }) {
    // Starts loaded, so the server-rendered icon shows before hydration; callers key this on src to start over.
    const [state, setState] = useState<'loading' | 'loaded' | 'failed'>('loaded');

    function checkImage(img: HTMLImageElement | null) {
        if (img && !img.complete)
            setState('loading');
        else if (img?.naturalWidth === 0)
            setState('failed');
    }

    return (
        <>
            <span className={`grid size-full place-items-center [grid-area:1/1] ${state === 'failed' ? '' : 'invisible'}`}>{letter}</span>
            {/* eslint-disable-next-line @next/next/no-img-element -- already a 96px WebP from our API; next/image would re-optimize it */}
            <img
                ref={checkImage}
                src={src}
                alt=""
                decoding="async"
                draggable={false}
                loading={loading}
                className={`size-full object-cover [grid-area:1/1] motion-safe:transition-opacity motion-safe:duration-150 ${state === 'loading' ? 'opacity-0' : ''} ${state === 'failed' ? 'invisible' : ''}`}
                onLoad={() => setState('loaded')}
                onError={() => setState('failed')}
            />
        </>
    );
}
