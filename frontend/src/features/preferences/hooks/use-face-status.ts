// Whether the chosen reading face failed to load. One answer per face for the page's life, so the live line and the
// typeface rows agree; while it has failed, <html data-face-fallback> sets the reading face back to Onest.

import 'client-only';
import { useEffect, useSyncExternalStore } from 'react';
import type { ReadingValues } from '../reading-settings';

type Face = ReadingValues['face'];

export interface FaceStatus {
    isFailed: boolean;
    // Downloads the face again.
    retry: () => Promise<void>;
}

const failedFaces = new Set<Face>();
const listeners = new Set<() => void>();

export function useFaceStatus(face: Face): FaceStatus {
    const isFailed = useSyncExternalStore(subscribe, () => failedFaces.has(face), () => false);

    useEffect(() => {
        if (face !== 'auto')
            void checkFace(face);
    }, [face]);

    useEffect(() => {
        document.documentElement.toggleAttribute('data-face-fallback', isFailed);
    }, [isFailed]);

    return { isFailed, retry: () => retryFace(face) };
}

function subscribe(listener: () => void) {
    listeners.add(listener);

    return () => listeners.delete(listener);
}

async function checkFace(face: Face) {
    const family = familyOf(face);
    let isLoaded = false;

    // No name, no way to tell (a page without next/font's classes): leave the face as it is.
    if (!family)
        return;

    try {
        isLoaded = (await document.fonts.load(`1em ${family}`)).length > 0;
    } catch {
        isLoaded = false;
    }

    setFailed(face, !isLoaded);
}

function setFailed(face: Face, isFailed: boolean) {
    if (isFailed === failedFaces.has(face))
        return;

    if (isFailed)
        failedFaces.add(face);
    else
        failedFaces.delete(face);

    listeners.forEach((listener) => listener());
}

// A face that failed stays failed in the browser (document.fonts.load won't fetch it again), so a retry adds fresh copies
// made from the page's own @font-face rules; any copy that loads is the face back.
async function retryFace(face: Face) {
    const family = familyOf(face)?.replaceAll('"', '');
    const rules = [...document.styleSheets]
        .flatMap((sheet) => {
            try {
                return [...sheet.cssRules];
            } catch {
                return [];
            }
        })
        .filter((rule): rule is CSSFontFaceRule => rule instanceof CSSFontFaceRule && rule.style.getPropertyValue('font-family').replaceAll('"', '') === family);

    const copies = await Promise.allSettled(rules.map(addFace));

    setFailed(face, !copies.some((copy) => copy.status === 'fulfilled'));
}

async function addFace({ style, parentStyleSheet }: CSSFontFaceRule) {
    // A rule's url() is relative to its stylesheet; a FontFace's to the page.
    const src = style.getPropertyValue('src').replace(/url\("?([^")]+)"?\)/g, (_, path: string) => `url("${new URL(path, parentStyleSheet?.href ?? document.baseURI).href}")`);
    const copy = new FontFace(style.getPropertyValue('font-family').replaceAll('"', ''), src, {
        style: style.getPropertyValue('font-style') || 'normal',
        weight: style.getPropertyValue('font-weight') || 'normal',
        unicodeRange: style.getPropertyValue('unicode-range') || undefined,
    });

    document.fonts.add(await copy.load());
}

// next/font names each face's family in a custom property on <html> (`"Lexend", "Lexend Fallback"`): the first name is
// the web font itself.
function familyOf(face: Face): string | undefined {
    return getComputedStyle(document.documentElement).getPropertyValue(`--font-${face}`).split(',')[0]?.trim();
}
