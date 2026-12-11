'use client';

// An article's picture in a box of its own ratio, so nothing moves as it loads or fails: a flat tint while it loads, and the
// quiet pattern with the feed's sticker only with no picture or after an error. Decorative: the row's title says what it is.

import { useState } from 'react';
import { FeedSticker } from '@/components/ui/feed-sticker';
import { stickerTilt } from '../quiet-pattern';
import { QuietPattern } from './quiet-pattern';

interface ItemPictureProps {
    // ItemSummary.imageUrl, from our image proxy.
    src: string | null;
    // The article's id: its pattern and its sticker's lean.
    seed: string;
    // The article's category colour as CSS; null for no colour (stone), which draws ink lines.
    color: string | null;
    sticker: { feedId: string; title: string; iconUrl: string | null };
    // A card, a phone's Media band, a text card's band.
    ratio: '3/2' | '3/1' | '9/2';
    // The first visible picture: fetched at once, ahead of the rest.
    priority?: boolean;
    // A card's sticker grows with the card; a Media row's keeps the byline's size.
    stickerSize?: 'byline' | 'card';
}

// What a picture's address did, kept with that address.
interface Outcome {
    src: string;
    state: 'loaded' | 'failed';
    isTall: boolean;
}

// Each ratio's box, and its pattern's height on the 300-wide box the pattern is drawn on.
const RATIOS = {
    '3/2': { box: 'aspect-[3/2]', patternHeight: 200 },
    '3/1': { box: 'aspect-[3/1]', patternHeight: 100 },
    '9/2': { box: 'aspect-[9/2]', patternHeight: (300 * 2) / 9 },
};

export function ItemPicture({ src, seed, color, sticker, ratio, priority = false, stickerSize = 'byline' }: ItemPictureProps) {
    // Kept with its address, so a new address starts loading again.
    const [outcome, setOutcome] = useState<Outcome | null>(null);
    const state = src === null ? 'none' : outcome?.src === src ? outcome.state : 'loading';
    const isTall = state === 'loaded' && outcome?.isTall === true;
    const boxStyle = { '--picture-field': color ?? undefined };

    function settle(img: HTMLImageElement, result: Outcome['state']) {
        if (src !== null)
            setOutcome({ src, state: result, isTall: img.naturalHeight > img.naturalWidth });
    }

    // A server-rendered picture that loaded or failed before hydration fired no event React heard.
    function checkImage(img: HTMLImageElement | null) {
        if (img?.complete && state === 'loading')
            settle(img, img.naturalWidth === 0 ? 'failed' : 'loaded');
    }

    return (
        <div data-state={state} data-tall={isTall || undefined} className={`item-picture relative overflow-hidden rounded-control ${RATIOS[ratio].box}`} style={boxStyle}>
            {(state === 'loading' || state === 'loaded') && (
                // eslint-disable-next-line @next/next/no-img-element -- already a resized WebP from our image proxy; next/image would resize it again
                <img
                    ref={checkImage}
                    src={src ?? undefined}
                    alt=""
                    decoding="async"
                    loading={priority ? 'eager' : 'lazy'}
                    fetchPriority={priority ? 'high' : undefined}
                    className="absolute inset-0 size-full object-cover"
                    onLoad={(event) => settle(event.currentTarget, 'loaded')}
                    onError={(event) => settle(event.currentTarget, 'failed')}
                />
            )}
            {(state === 'none' || state === 'failed') && (
                <>
                    <QuietPattern seed={seed} height={RATIOS[ratio].patternHeight} isInk={color === null} />
                    <span className="absolute right-3 bottom-3 flex">
                        <FeedSticker feedId={sticker.feedId} title={sticker.title} iconUrl={sticker.iconUrl} size={stickerSize} tilt={stickerTilt(seed)} />
                    </span>
                </>
            )}
        </div>
    );
}
