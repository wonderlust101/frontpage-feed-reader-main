'use client';

// An article's picture in a box of its own ratio, so nothing moves as it loads or fails: a flat tint while it loads, and the
// quiet pattern with the feed's sticker only with no picture or after an error. Decorative: the row's title says what it is.

import { useState } from 'react';
import { PICTURE_BOX, QuietFill, type QuietPictureProps } from './quiet-picture';

interface ItemPictureProps extends QuietPictureProps {
    // ItemSummary.imageUrl, from our image proxy.
    src: string | null;
    // The first visible picture: fetched at once, ahead of the rest.
    priority?: boolean;
    // How wide the box is drawn, as <img sizes>: given, the proxy's 320px copy is offered beside the 640px one.
    sizes?: string;
}

// What a picture's address did, kept with that address.
interface Outcome {
    src: string;
    state: 'loaded' | 'failed';
    isTall: boolean;
}

export function ItemPicture({ src, priority = false, sizes, ...quiet }: ItemPictureProps) {
    // Kept with its address, so a new address starts loading again.
    const [outcome, setOutcome] = useState<Outcome | null>(null);
    const state = src === null ? 'none' : outcome?.src === src ? outcome.state : 'loading';
    const isTall = state === 'loaded' && outcome?.isTall === true;
    // The proxy's thumbnail link ("…/thumbnail?url&sig") takes w=320 for its smaller copy.
    const srcSet = src?.includes('/thumbnail?') && sizes ? `${src}&w=320 320w, ${src} 640w` : undefined;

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
        <div data-state={state} data-tall={isTall || undefined} className={PICTURE_BOX[quiet.ratio]} style={{ '--picture-field': quiet.color ?? undefined }}>
            {(state === 'loading' || state === 'loaded') && (
                // eslint-disable-next-line @next/next/no-img-element -- already a resized WebP from our image proxy; next/image would resize it again
                <img
                    ref={checkImage}
                    src={src ?? undefined}
                    srcSet={srcSet}
                    sizes={srcSet && sizes}
                    alt=""
                    decoding="async"
                    loading={priority ? 'eager' : 'lazy'}
                    fetchPriority={priority ? 'high' : undefined}
                    className="absolute inset-0 size-full object-cover"
                    onLoad={(event) => settle(event.currentTarget, 'loaded')}
                    onError={(event) => settle(event.currentTarget, 'failed')}
                />
            )}
            {(state === 'none' || state === 'failed') && <QuietFill {...quiet} />}
        </div>
    );
}
