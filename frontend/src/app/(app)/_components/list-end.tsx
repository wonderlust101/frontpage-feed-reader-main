// The foot of an article list: that there's more, with the button for it and the rows to come; or, at the end, a
// "That's everything" sticker and Back to top.

import { useEffect, useEffectEvent, useId, useRef, useState } from 'react';
import { FailedArticleRows } from '@/components/feedback/failed-rows';
import { TiltedLabel } from '@/components/feedback/tilted-label';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { useHeld } from '@/lib/hooks/use-held';
import { useIsHydrated } from '@/lib/hooks/use-is-hydrated';
import { useOnline } from '@/lib/hooks/use-online';
import { busyAtLeast } from '@/lib/min-busy';
import type { ListEndState } from '../_lib/list-end-state';

interface ListEndProps {
    state: ListEndState;
    shown: number;
    total: number | null;
    // Settles once the page is in, or failed.
    onLoadMore: () => Promise<unknown>;
    // Load more came into view: the next page, without moving focus.
    onAutoLoad: () => void;
    onBackToTop: () => void;
    // What the end's line counts in place of "N articles" (the Unread filter: "25 unread", or caught up).
    countText?: string;
}

const HAIRLINE = <span aria-hidden="true" className="flex-1 border-t border-rule-soft" />;

export function ListEnd({ state, shown, total: counted, onLoadMore, onAutoLoad, onBackToTop, countText }: ListEndProps) {
    // The server's HTML is without it, and the counts may be here before the browser has taken that over.
    const total = useIsHydrated() ? counted : null;
    const buttonRef = useRef<HTMLButtonElement>(null);
    const countId = useId();
    const autoLoad = useEffectEvent(onAutoLoad);
    // Offline a press could only fail, so the button waits for the connection, in its place.
    const isOff = !useOnline() && state.kind === 'more';
    const isMore = state.kind === 'more' && !isOff;
    // The failure stays on screen while the page is asked for again, by a press or once back online.
    const hasFailed = useHeld(state.kind === 'failed', state.kind === 'loading');
    const [isTrying, setIsTrying] = useState(false);
    // When a Try Again failed too, until a page comes in: that failure is told apart from the first.
    const [retriedAt, setRetriedAt] = useState<string | null>(null);

    if (retriedAt !== null && (state.kind === 'more' || state.kind === 'end'))
        setRetriedAt(null);

    // Only while there's a page to ask for: loading, a failure, no connection or the end ask nothing, so no request loop.
    // A screen ahead, and only while the button is still below the fold: the next page lands out of sight. Once the button
    // is on screen (a jump to the bottom) it stays a button, so rows never land above the end the reader can see. Not
    // while it has focus either: a keyboard reader waits for Enter, so rows never appear under their focus.
    useEffect(() => {
        const button = buttonRef.current;

        if (!isMore || !button)
            return;

        const observer = new IntersectionObserver((entries) => {
            if (document.activeElement !== button && entries.some((entry) => entry.isIntersecting && entry.boundingClientRect.top >= window.innerHeight))
                autoLoad();
        }, { rootMargin: '0px 0px 100% 0px' });

        observer.observe(button);

        return () => observer.disconnect();
    }, [isMore]);

    if (state.kind === 'end') {
        const count = total ?? shown;

        return (
            <div className="mt-10 flex flex-col items-center gap-3">
                <div className="flex w-full items-center gap-4">
                    {HAIRLINE}
                    <span className="inline-flex min-h-9 min-w-0 rotate-[-3deg] items-center text-center wrap-anywhere rounded-full border-3 border-on-field bg-paper px-4 font-display text-ui font-bold text-on-field [forced-color-adjust:none]">
                        That’s Everything
                    </span>
                    {HAIRLINE}
                </div>
                {/* One centred line of text and an inline-flex button: flex keeps them on one centre line, not two baselines. */}
                <p suppressHydrationWarning className="flex flex-wrap items-center justify-center gap-x-1 text-meta text-muted">
                    {countText ?? `${count.toLocaleString()} ${count === 1 ? 'article' : 'articles'}`} ·{' '}
                    <button type="button" onClick={onBackToTop} className="inline-flex min-h-6 items-center gap-1 font-semibold text-ink underline decoration-1 underline-offset-4 hover:decoration-2 pointer-coarse:relative pointer-coarse:before:absolute pointer-coarse:before:inset-x-0 pointer-coarse:before:-inset-y-2.5">
                        Back to Top
                        <Icon name="move-up" size="inline" />
                    </button>
                </p>
            </div>
        );
    }

    const isFailed = hasFailed && state.kind !== 'more';
    const isLoading = state.kind === 'loading' && !isFailed;
    const isRetrying = isFailed && (isTrying || state.kind === 'loading');

    function press() {
        const at = new Date().toLocaleTimeString(undefined, { timeStyle: 'short' });
        const loading = onLoadMore();

        if (!isFailed)
            return;

        setIsTrying(true);
        void busyAtLeast(loading).finally(() => {
            setIsTrying(false);
            setRetriedAt(at);
        });
    }

    // One button through Load more, Loading and Try again: focus stays on it, and it's never disabled (that drops focus).
    return (
        <div className="@container mt-10">
            <div className="grid grid-cols-[minmax(0,1fr)] items-center gap-x-4 @min-[19em]:grid-cols-[minmax(0,1fr)_auto] @min-[40em]:grid-cols-[auto_minmax(0,1fr)_auto]">
                <div className="-ml-1 @min-[40em]:self-end">{LABELS[isFailed ? 'failed' : state.kind]}</div>
                <p className="type-state-row mt-2 text-balance @min-[19em]:col-span-2 @min-[40em]:col-span-1 @min-[40em]:mt-0 @min-[40em]:self-end">
                    {isFailed ? 'The Next Batch Didn’t Show Up' : isLoading ? 'Getting More Articles' : 'There’s More to Read'}
                </p>
                <p suppressHydrationWarning id={countId} className="mt-0.5 text-meta text-ink-2 @min-[19em]:col-span-2 @min-[40em]:mt-3">
                    {total === null ? `Showing ${shown.toLocaleString()}` : `Showing ${shown.toLocaleString()} of ${total.toLocaleString()}`}
                    {isOff && ' · Waiting for your connection'}
                    {isFailed && retriedAt && ` · Still a no-show at ${retriedAt}`}
                </p>
                <Button
                    ref={buttonRef}
                    data-load-more
                    variant={isLoading ? 'secondary' : 'primary'}
                    size="grow"
                    aria-busy={isLoading || isRetrying || undefined}
                    aria-disabled={isOff || undefined}
                    aria-describedby={isOff ? countId : undefined}
                    className={`min-w-35.5 justify-center aria-disabled:cursor-not-allowed aria-disabled:opacity-40 @max-[19em]:mt-4 @min-[19em]:col-start-2 @min-[19em]:row-start-1 @min-[40em]:col-start-3 @min-[40em]:row-end-3 ${isLoading ? 'border-2! border-edge!' : ''}`}
                    onClick={isLoading || isRetrying || isOff ? undefined : press}
                >
                    {state.kind === 'more' ? `Load ${state.next} More` : isLoading ? 'Loading…' : isRetrying ? 'Trying…' : 'Try Again'}
                </Button>
            </div>
            {isFailed ? <FailedArticleRows count={2} isTrying={isRetrying} className="mt-9.5" /> : NEXT_ROWS}
        </div>
    );
}

const LABELS = {
    more: <TiltedLabel tone="paper" size="small" icon="article">Keep Reading</TiltedLabel>,
    loading: <TiltedLabel tone="paper" size="small" icon="refresh">One Moment</TiltedLabel>,
    failed: <TiltedLabel size="small">Didn’t Load</TiltedLabel>,
};

// The rows to come, fading out.
const NEXT_ROWS = (
    <div aria-hidden="true" className="mt-4 h-19 overflow-hidden mask-[linear-gradient(#000_25%,transparent)]">
        {['76%', '58%'].map((width) => (
            <div key={width} className="flex gap-3.5 border-t-[1.5px] border-edge py-4 @min-[36em]:gap-6">
                <span className="ghost-bar h-3.5 w-11.5 flex-none rounded-tag bg-skeleton @min-[36em]:w-29" />
                <span className="flex-1">
                    <span className="ghost-bar block h-4 rounded-tag bg-skeleton" style={{ width }} />
                </span>
            </div>
        ))}
    </div>
);
