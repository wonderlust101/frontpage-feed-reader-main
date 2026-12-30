'use client';

// The article's body: HTML the API has already cleaned (no scripts, approved embeds only), set as is. Next keeps a
// visited page mounted but hidden: hiding pauses its media and takes its iframes out (changing src would add history).

import { useEffect, useId, useLayoutEffect, useRef, type MouseEvent } from 'react';
import { QuietBar, QuietRetryButton } from '@/components/feedback/quiet-bar';
import { focusHeadingIfLost } from '../_lib/focus-page-heading';
import { isPlainClick } from '../_lib/plain-click';
import { useHideBrokenImages } from '../_hooks/use-hide-broken-images';

export function ArticleBody({ html, language }: { html: string; language?: string | null }) {
    const ref = useRef<HTMLDivElement>(null);
    const idBase = useId();
    // Each iframe taken out while hidden, behind the comment that holds its place.
    const parkedFrames = useRef(new Map<Comment, HTMLIFrameElement>());

    const pictures = useHideBrokenImages(ref, html);

    // Once they are all here the note goes, and its button with it: focus goes to the title rather than nowhere.
    async function loadPictures() {
        await pictures.retry();
        focusHeadingIfLost();
    }

    // A code block or table wider than the column scrolls inside its own box. Chromium lets the keyboard reach such a
    // box, Safari doesn't: one that overflows becomes a named, focusable region, and stops being one when it fits again.
    // A table is never re-roled (it would stop being a table to a screen reader): it gets a wrapper that scrolls and is
    // named by its caption; code blocks are numbered, so each region has its own name.
    useEffect(() => {
        const box = ref.current;

        if (!box)
            return;

        box.querySelectorAll('table').forEach((table, index) => {
            if (table.parentElement?.classList.contains('table-scroll'))
                return;

            const wrapper = document.createElement('div');
            const caption = table.querySelector('caption');

            wrapper.className = 'table-scroll';

            if (caption) {
                caption.id = caption.id || `${idBase}-table-${index + 1}`;
                wrapper.dataset.labelledby = caption.id;
            } else {
                wrapper.dataset.label = `Table ${index + 1}`;
            }

            table.replaceWith(wrapper);
            wrapper.append(table);
        });

        box.querySelectorAll('pre').forEach((pre, index) => {
            pre.dataset.label = `Code block ${index + 1}`;
        });

        const mark = () => {
            for (const block of box.querySelectorAll<HTMLElement>('pre, .table-scroll')) {
                const scrolls = block.scrollWidth > block.clientWidth;

                if (scrolls && block.getAttribute('role') !== 'region') {
                    block.tabIndex = 0;
                    block.setAttribute('role', 'region');

                    if (block.dataset.labelledby)
                        block.setAttribute('aria-labelledby', block.dataset.labelledby);
                    else
                        block.setAttribute('aria-label', block.dataset.label ?? '');
                } else if (!scrolls && block.getAttribute('role') === 'region') {
                    for (const name of ['tabindex', 'role', 'aria-label', 'aria-labelledby'])
                        block.removeAttribute(name);
                }
            }
        };
        const observer = new ResizeObserver(mark);

        observer.observe(box);

        return () => observer.disconnect();
    }, [html, idBase]);

    // A footnote jump scrolls within the article and swaps the address's fragment in place: a pushed entry would make
    // Back walk the footnotes instead of returning to the list. Focus follows, for a screen reader.
    function jumpInPage(event: MouseEvent<HTMLDivElement>) {
        const link = (event.target as Element).closest<HTMLAnchorElement>('a[href^="#"]');

        if (!link || !isPlainClick(event))
            return;

        const id = decoded(link.hash.slice(1));
        // Looked up in this body only: Next keeps a visited article mounted but hidden, and its "fn1" would come first.
        const target = id ? [...(ref.current?.querySelectorAll<HTMLElement>('[id]') ?? [])].find((element) => element.id === id) : undefined;

        // Every in-page link stays in this page and out of history, including one whose note isn't here (a preview cut
        // it off): that one does nothing.
        event.preventDefault();

        if (!target)
            return;

        history.replaceState(history.state, '', link.hash);

        if (!target.hasAttribute('tabindex'))
            target.tabIndex = -1;

        target.focus({ preventScroll: true });
        target.scrollIntoView({ block: 'start' });
    }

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

    // The click is the links' (in-page jumps; Enter on a link fires it too), handled here rather than on each link.
    return (
        <>
            {pictures.hasBroken && (
                <QuietBar icon="pictures" title="Some pictures didn’t load." action={<QuietRetryButton label="Try Again" busyLabel="Trying…" onPress={loadPictures} />} className="mb-6">
                    The words are all here.
                </QuietBar>
            )}
            <div ref={ref} className="article-body" dir="auto" lang={language ?? undefined} onClick={jumpInPage} dangerouslySetInnerHTML={{ __html: html }} />
        </>
    );
}

// The id an in-page link names. One with a stray "%" can't be decoded, and stands for itself.
function decoded(id: string): string {
    try {
        return decodeURIComponent(id);
    } catch {
        return id;
    }
}
