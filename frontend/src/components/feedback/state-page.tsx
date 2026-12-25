// A whole page that failed to load, or isn't there: its label, what happened, why and what to do, beside the outline of what
// should have been here. On a narrow page the outline goes below, or peeks in beside the headline when more follows.

import type { ReactNode } from 'react';
import { StateArt, type ArtKind, type ArtTone } from './state-art';
import { TiltedLabel } from './tilted-label';

interface StatePageProps {
    tone: ArtTone;
    kind: ArtKind;
    line: ReactNode;
    // What to do: Try Again, or the way on.
    children: ReactNode;
    // Under it all: what to read instead.
    more?: ReactNode;
    // Inside a page that already has its margins (the article page): it reaches over them, so the drawing meets the edge.
    isFramed?: boolean;
    // On a page of its own (no shell above it), under the logo.
    isAlone?: boolean;
}

const STATE_SUBJECT: Record<ArtKind, string> = { article: 'This Article', category: 'This Category', feed: 'This Feed', page: 'This Page' };

export const HICCUP = 'That’s a hiccup on our side. Try again and we’ll go find it.';

const ENDING: Record<ArtTone, string> = { error: 'Didn’t Show Up', missing: 'Isn’t Here' };

export function stateTitle(tone: ArtTone, kind: ArtKind): string {
    return `${STATE_SUBJECT[kind]} ${ENDING[tone]}`;
}

export function StatePage({ tone, kind, line, children, more, isFramed = false, isAlone = false }: StatePageProps) {
    const isPeeking = more !== undefined;
    const sides = isFramed ? 'px-gutter @min-[48em]:pr-[calc(var(--gutter)+2.5rem)]' : 'px-5 @min-[48em]:pr-19 @min-[48em]:pl-17';
    // A failed page fills the window, so its words sit in the middle; one with more below keeps to its own height. The article page's own
    // Back row and foot take 6rem.
    const room = isFramed ? 'min-h-[calc(100dvh-var(--shell-header-h)-6rem)]' : 'min-h-[calc(100dvh-var(--shell-header-h))]';
    const height = isPeeking
        ? 'pt-9 pb-7 @min-[48em]:pt-23 @min-[48em]:pb-24'
        : `pt-13 pb-30 @min-[48em]:py-10 ${isAlone ? 'flex-1' : room}`;
    const columns = isPeeking ? '@min-[22em]:grid-cols-[auto_minmax(0,1fr)] @min-[22em]:gap-x-4' : '';
    const art = isPeeking
        ? 'mt-4 mb-9 w-62.5 @max-[22em]:hidden'
        : 'order-last mx-1.5 mt-16 max-w-100 @min-[48em]:order-none @min-[48em]:mx-0';

    return (
        <div className={`@container text-ui ${isFramed ? '-mx-gutter' : 'mx-auto w-full max-w-page'} ${isAlone ? 'flex flex-1 flex-col' : ''}`}>
            <div className={`grid content-start overflow-clip @min-[48em]:grid-cols-[minmax(0,1fr)_auto] @min-[48em]:content-center @min-[48em]:gap-x-12 ${columns} ${height} ${sides}`}>
                <div className="@min-[48em]:self-end">
                    <div className="mb-4 @min-[48em]:mb-4.5 @min-[48em]:-ml-1.5">
                        {tone === 'error' ? <TiltedLabel>Didn’t Load</TiltedLabel> : <TiltedLabel tone="warning" icon="search">Missing</TiltedLabel>}
                    </div>
                    <StateHeading tone={tone} kind={kind} />
                </div>
                <div className={`@min-[48em]:col-start-2 @min-[48em]:row-span-2 @min-[48em]:row-start-1 @min-[48em]:my-0 @min-[48em]:block @min-[48em]:max-w-none @min-[48em]:self-center ${kind === 'page' ? '@min-[48em]:w-90 @min-[60em]:w-115' : '@min-[48em]:w-90'} ${art}`}>
                    <StateArt kind={kind} tone={tone} isPeeking={isPeeking} />
                </div>
                <div className={`mt-2.5 min-w-0 ${isPeeking ? 'col-span-full @min-[48em]:col-span-1' : ''}`}>
                    <p className="mb-5 text-balance text-ink-2">{line}</p>
                    {children}
                </div>
            </div>
            {more && <div className={`pb-12 @min-[48em]:pb-14 ${sides}`}>{more}</div>}
        </div>
    );
}

// Two lines, broken where the sentence turns.
export function StateHeading({ tone, kind }: { tone: ArtTone; kind: ArtKind }) {
    return (
        <h1 tabIndex={-1} className="type-state-page">
            <span className="block">{STATE_SUBJECT[kind]}</span> <span className="block">{ENDING[tone]}</span>
        </h1>
    );
}
