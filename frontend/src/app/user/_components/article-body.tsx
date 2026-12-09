'use client';

// The article's body: HTML the API has already cleaned (no scripts, approved embeds only), set as is. Next keeps a
// visited page mounted but hidden, so hiding pauses its media and blanks its iframes; showing it again puts them back.

import { useLayoutEffect, useRef } from 'react';
import { useHideBrokenImages } from '../_hooks/use-hide-broken-images';

export function ArticleBody({ html }: { html: string }) {
    const ref = useRef<HTMLDivElement>(null);
    const frameSources = useRef(new Map<HTMLIFrameElement, string>());

    useHideBrokenImages(ref);

    useLayoutEffect(() => {
        const box = ref.current;
        const sources = frameSources.current;

        for (const [frame, src] of sources)
            frame.src = src;

        sources.clear();

        return () => {
            if (!box)
                return;

            for (const media of box.querySelectorAll('video, audio'))
                (media as HTMLMediaElement).pause();

            for (const frame of box.querySelectorAll('iframe')) {
                sources.set(frame, frame.src);
                frame.src = 'about:blank';
            }
        };
    }, [html]);

    return <div ref={ref} className="article-body" dir="auto" dangerouslySetInnerHTML={{ __html: html }} />;
}
