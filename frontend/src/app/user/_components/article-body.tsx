'use client';

// The article's body: HTML the API has already cleaned (no scripts, approved embeds only), set as is. Next keeps a
// visited page mounted but hidden: hiding pauses its media and takes its iframes out (changing src would add history).

import { useLayoutEffect, useRef } from 'react';
import { useHideBrokenImages } from '../_hooks/use-hide-broken-images';

export function ArticleBody({ html }: { html: string }) {
    const ref = useRef<HTMLDivElement>(null);
    // Each iframe taken out while hidden, behind the comment that holds its place.
    const parkedFrames = useRef(new Map<Comment, HTMLIFrameElement>());

    useHideBrokenImages(ref);

    useLayoutEffect(() => {
        const box = ref.current;
        const parked = parkedFrames.current;

        // A no-op for a mark whose HTML was replaced meanwhile: it has no parent.
        for (const [mark, frame] of parked)
            mark.replaceWith(frame);

        parked.clear();

        return () => {
            if (!box)
                return;

            for (const media of box.querySelectorAll('video, audio'))
                (media as HTMLMediaElement).pause();

            for (const frame of box.querySelectorAll('iframe')) {
                const mark = document.createComment('');

                frame.replaceWith(mark);
                parked.set(mark, frame);
            }
        };
    }, [html]);

    return <div ref={ref} className="article-body" dir="auto" dangerouslySetInnerHTML={{ __html: html }} />;
}
