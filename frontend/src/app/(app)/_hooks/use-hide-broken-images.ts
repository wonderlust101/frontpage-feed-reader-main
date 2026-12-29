'use client';

// Marks each image in a box that is here (`data-loaded`), and hides one that fails, even before hydration, with a link or
// paragraph left empty by it; a figcaption stays. Says whether any failed, and loads them again.

import { useEffect, useState, type RefObject } from 'react';

export interface BrokenImages { hasBroken: boolean; retry: () => Promise<void> }

export function useHideBrokenImages(ref: RefObject<HTMLElement | null>, html: string): BrokenImages {
    const [hasBroken, setHasBroken] = useState(false);
    const [checkedHtml, setCheckedHtml] = useState(html);

    // New HTML brings new pictures.
    if (checkedHtml !== html) {
        setCheckedHtml(html);
        setHasBroken(false);
    }

    useEffect(() => {
        const box = ref.current;

        if (!box)
            return;

        for (const img of box.querySelectorAll('img')) {
            if (!img.complete)
                continue;

            if (img.naturalWidth === 0)
                hide(img);
            else
                markLoaded(img);
        }

        function hide(img: HTMLImageElement) {
            hideImage(img);
            setHasBroken(true);
        }

        // error and load don't bubble, so the box listens in the capture phase.
        function onError(event: Event) {
            if (event.target instanceof HTMLImageElement)
                hide(event.target);
        }

        function onLoad(event: Event) {
            if (event.target instanceof HTMLImageElement)
                markLoaded(event.target);
        }

        box.addEventListener('error', onError, true);
        box.addEventListener('load', onLoad, true);

        return () => {
            box.removeEventListener('error', onError, true);
            box.removeEventListener('load', onLoad, true);
        };
    }, [ref, html]);

    // Each is loaded off the page and takes its place only once it is here, so a second failure shows nothing broken.
    async function retry() {
        const broken = [...(ref.current?.querySelectorAll<HTMLImageElement>('img[hidden]') ?? [])];

        await Promise.all(broken.map(async (img) => {
            const fresh = img.cloneNode() as HTMLImageElement;

            fresh.hidden = false;
            // A lazy image off the page would never start.
            fresh.loading = 'eager';

            if (await loads(fresh, img.src)) {
                markLoaded(fresh);
                img.replaceWith(fresh);
                showAround(fresh);
            }
        }));

        setHasBroken(Boolean(ref.current?.querySelector('img[hidden]')));
    }

    return { hasBroken, retry };
}

function loads(img: HTMLImageElement, src: string): Promise<boolean> {
    return new Promise((resolve) => {
        img.onload = () => resolve(true);
        img.onerror = () => resolve(false);
        img.src = src;
    });
}

function markLoaded(img: HTMLImageElement) {
    img.dataset.loaded = '';
}

// A link the image was all of would be an invisible tab stop, named only "(opens in new tab)".
function hideImage(img: HTMLImageElement) {
    img.hidden = true;

    const link = img.closest('a');

    if (!link || !isEmptyNow(link))
        return;

    link.hidden = true;

    const paragraph = link.closest('p');

    if (paragraph && isEmptyNow(paragraph))
        paragraph.hidden = true;
}

// Brings back the link and paragraph hideImage took away with it.
function showAround(img: HTMLImageElement) {
    const link = img.closest('a');
    const paragraph = link?.closest('p');

    if (link)
        link.hidden = false;

    if (paragraph)
        paragraph.hidden = false;
}

// No text and no image still showing.
function isEmptyNow(element: HTMLElement) {
    return element.textContent?.trim() === '' && [...element.querySelectorAll('img')].every((img) => img.hidden);
}
