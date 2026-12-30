// Runs the stickers' story in its box (_lib/sticker-story.ts). Its script waits until the page is there; if it can't load
// there are no stickers, and the page is whole without them.

import { useEffect, useRef } from 'react';
import { scrollRestored } from '../_lib/scroll-restored';

const loadStory = () => import('../_lib/sticker-story');

export function useStickerStory<T extends HTMLElement>() {
    const ref = useRef<T>(null);

    useEffect(() => {
        const pin = ref.current;
        let isGone = false;
        let stop = () => {};

        async function start() {
            try {
                const [{ startStickerStory }] = await Promise.all([loadStory(), document.fonts.ready, scrollRestored()]);

                if (pin && !isGone)
                    stop = startStickerStory(pin);
            } catch {
                // No story. Thrown on, this would replace the whole landing (app/error.tsx).
            }
        }

        void start();

        return () => {
            isGone = true;
            stop();
        };
    }, []);

    return ref;
}
