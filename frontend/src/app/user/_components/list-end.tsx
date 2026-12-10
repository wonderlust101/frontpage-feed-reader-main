// The foot of an article list: Load more between two hairlines, with what's shown under it; or, at the end, a
// "That's everything" sticker and Back to top.

import { useEffect, useEffectEvent, useRef, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import type { ListEndState } from '../_lib/list-end-state';

interface ListEndProps {
    state: ListEndState;
    shown: number;
    total: number | null;
    onLoadMore: () => void;
    // Load more came into view: the next page, without moving focus.
    onAutoLoad: () => void;
    onBackToTop: () => void;
    // At the end, after Back to top: the list's "Mark N as read".
    sweep?: ReactNode;
    // What the end's line counts in place of "N articles" (the Unread filter: "25 unread", or caught up).
    countText?: string;
}

const HAIRLINE = <span aria-hidden="true" className="flex-1 border-t border-rule-soft" />;

export function ListEnd({ state, shown, total, onLoadMore, onAutoLoad, onBackToTop, sweep, countText }: ListEndProps) {
    const buttonRef = useRef<HTMLButtonElement>(null);
    const autoLoad = useEffectEvent(onAutoLoad);
    const isMore = state.kind === 'more';

    // Only while there's a page to ask for: loading, a failure (offline, say) or the end ask nothing, so no request loop.
    // Seen again after a page lands (the button still in view), it asks for the next one. Not while the button has focus:
    // a keyboard reader waits for Enter, so rows never appear under their focus.
    useEffect(() => {
        const button = buttonRef.current;

        if (!isMore || !button)
            return;

        const observer = new IntersectionObserver((entries) => {
            if (document.activeElement !== button && entries.some((entry) => entry.isIntersecting))
                autoLoad();
        }, { rootMargin: '0px 0px 20% 0px' });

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
                        That&apos;s everything
                    </span>
                    {HAIRLINE}
                </div>
                {/* One centred line of text and two inline-flex buttons: flex keeps them on one centre line, not three baselines. */}
                <p className="flex flex-wrap items-center justify-center gap-x-1 text-meta text-muted">
                    {countText ?? `${count.toLocaleString()} ${count === 1 ? 'article' : 'articles'}`} ·{' '}
                    <button type="button" onClick={onBackToTop} className="inline-flex min-h-6 items-center gap-1 font-semibold text-ink underline decoration-1 underline-offset-4 hover:decoration-2 pointer-coarse:relative pointer-coarse:before:absolute pointer-coarse:before:inset-x-0 pointer-coarse:before:-inset-y-2.5">
                        Back to top
                        <Icon name="move-up" size="inline" />
                    </button>
                    {/* The "·" goes with the sweep: hidden (in place) when there's nothing left to mark. */}
                    {sweep && <span className="inline-flex items-center gap-x-1 has-[[data-mark-all-read][aria-hidden=true]]:invisible">· {sweep}</span>}
                </p>
            </div>
        );
    }

    const isLoading = state.kind === 'loading';

    // One button through Load more, Loading and Try again: focus stays on it, and it's never disabled (that drops focus).
    return (
        <div className="mt-10 flex flex-col items-center gap-3">
            <div className="flex w-full items-center gap-4">
                {HAIRLINE}
                <Button ref={buttonRef} data-load-more variant="secondary" aria-busy={isLoading || undefined} className="w-full max-w-60 justify-center" onClick={isLoading ? undefined : onLoadMore}>
                    {isLoading && <Icon name="loading" className="motion-safe:animate-spin" />}
                    {state.kind === 'more' ? `Load ${state.next} more` : isLoading ? 'Loading…' : 'Try again'}
                </Button>
                {HAIRLINE}
            </div>
            <p className="text-meta text-muted">
                {state.kind === 'failed' && <strong className="font-semibold text-error">Couldn&apos;t load more. </strong>}
                {total === null ? `Showing ${shown.toLocaleString()}` : `Showing ${shown.toLocaleString()} of ${total.toLocaleString()}`}
            </p>
        </div>
    );
}
