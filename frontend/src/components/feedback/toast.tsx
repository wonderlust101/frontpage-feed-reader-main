'use client';

// A short message after an action: what happened, what it happened to, then Undo or Try Again and ×. "done" leads with a
// lemon sticker while a line runs down its time (paused on hover or focus); "error" wears a red label and waits.

import type { Route } from 'next';
import Link from 'next/link';
import { useEffect, type ReactNode } from 'react';
import { buttonClassName } from '@/components/ui/button';
import { Icon, type IconName } from '@/components/ui/icon';
import { isTypingTarget } from '@/lib/typing-target';
import { useSwipeAway } from './hooks/use-swipe-away';
import { TiltedLabel } from './tilted-label';
import { MESSAGE_WINDOW_MS } from './toast-queue';

export interface ToastProps {
    tone: 'done' | 'error';
    // An error's tilted label.
    label?: string;
    // What happened: "Deleted" or "Couldn't move".
    lead: string;
    // What it happened to, on one line where room is short (see ToastMessage).
    name?: string;
    // Anything more to say, in full.
    children?: ReactNode;
    // The mark on the done tone's sticker.
    icon?: IconName;
    // The sticker's field in place of Lemon, as CSS (see ToastMessage).
    disc?: string;
    onUndo?: () => void;
    onRetry?: () => void;
    action?: { label: string; href: Route };
    onDismiss: () => void;
    windowMs?: number;
}

// Its padding is the toast's own: tighter on a phone, so the words keep the room.
const ACTION = 'flex-none justify-center px-3! py-2! @min-[28em]:px-4!';
const OUTLINED = buttonClassName('secondary', `${ACTION} border-2!`, 'grow');

// A glyph fills about half its sticker. One whose ink sits off the sticker's centre (measured) moves back by its offset; the
// feed glyph, which grows from its bottom-left corner, is smaller and nudged up and right so it looks centred.
const GLYPH = 'size-[56%]! stroke-[2.6]';
const GLYPHS: Partial<Record<IconName, string>> = {
    feed: 'size-[48%]! stroke-[2.6] translate-x-[6%] -translate-y-[6%]',
    categories: `${GLYPH} translate-x-[3.5%] translate-y-[3.5%]`,
    'mark-all-read': `${GLYPH} -translate-x-[3.5%] -translate-y-[3.5%]`,
    'sign-out': `${GLYPH} translate-x-[7%]`,
};

// Place it in a live region (the app shell's: polite for done, an alert for an error), so screen readers hear it.
export function Toast({ tone, label = 'Didn’t Save', lead, name, children, icon = 'undo', disc, onUndo, onRetry, action, onDismiss, windowMs = MESSAGE_WINDOW_MS }: ToastProps) {
    const isError = tone === 'error';
    const swipe = useSwipeAway(onDismiss);

    useEffect(() => {
        if (!onUndo)
            return;

        function undoOnShortcut(event: KeyboardEvent) {
            if (!isTypingTarget(event.target) && (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
                event.preventDefault();
                onUndo?.();
            }
        }

        window.addEventListener('keydown', undoOnShortcut);

        return () => window.removeEventListener('keydown', undoOnShortcut);
    }, [onUndo]);

    return (
        <div {...swipe} className="toast @container relative w-full max-w-135 rounded-control border-2 border-control-edge bg-workspace text-ui text-ink shadow-slab">
            {/* In the flow, half over the edge, so the words keep clear of it at every text size. */}
            {isError && (
                <div className="-mt-[1.2em] flex pl-3 text-label-small">
                    <TiltedLabel size="small">{label}</TiltedLabel>
                </div>
            )}
            {/* The buttons move under the words when those would be left too narrow (the largest text, the smallest phones). */}
            <div
                className={`flex flex-wrap items-center justify-end gap-x-2.25 gap-y-2 pr-2 pl-3 @min-[28em]:gap-x-3.5 @min-[28em]:pr-3.5 @min-[28em]:pl-4 ${isError ? 'pt-1 pb-2.5' : 'pt-2.5 pb-3.25'}`}
            >
                {!isError && (
                    // Lemon in both themes, or the toast's own field.
                    <span
                        aria-hidden="true"
                        className="grid size-7.5 flex-none -rotate-10 place-items-center rounded-full border-[2.5px] border-on-field bg-field-lemon text-on-field @min-[28em]:size-8.5"
                        style={disc ? { backgroundColor: disc } : undefined}
                    >
                        <Icon name={icon} size="inline" className={GLYPHS[icon] ?? GLYPH} />
                    </span>
                )}
                {/* In the phone drawer, where it shares the height with the list, it shows four lines at most (the live region
                    still reads it all), so a focused row can come up clear of it. */}
                {/* The unseen full stops keep the lines apart for screen readers; `relative` keeps a cut name's own inside the cut. */}
                <p className="min-w-[min(7rem,100%)] flex-1 basis-0 text-message-line text-ink-2 [overflow-wrap:anywhere] [dialog_&]:line-clamp-4">
                    <b className="block text-balance text-ink type-message">
                        {lead}
                        <span className="sr-only">. </span>
                    </b>
                    {name && (
                        <span title={name} className={`relative mt-0.5 block ${isError ? 'truncate' : '@min-[28em]:truncate'}`}>
                            {name}
                            <span className="sr-only">. </span>
                        </span>
                    )}
                    {children && <span className="mt-0.5 block">{children}</span>}
                    {/* The shortcut needs a keyboard, so touch screens don't hear about it. */}
                    {onUndo && <span className="sr-only pointer-coarse:hidden"> Press Control or Command Z to undo.</span>}
                </p>
                <span className="flex flex-none items-center gap-2.25 @min-[28em]:gap-3.5">
                    {onUndo && (
                        // The hint shows on hover, since the shortcut works from anywhere on the page.
                        <button type="button" onClick={onUndo} title="Ctrl or ⌘ + Z" aria-keyshortcuts="Control+Z Meta+Z" className={OUTLINED}>
                            <Icon name="undo" size="inline" />
                            Undo
                        </button>
                    )}
                    {onRetry && (
                        <button type="button" onClick={onRetry} className={buttonClassName('primary', ACTION, 'grow')}>
                            Try Again
                        </button>
                    )}
                    {action && (
                        <Link href={action.href} className={OUTLINED}>
                            {action.label}
                        </Link>
                    )}
                    <button type="button" aria-label="Close" onClick={onDismiss} className="grid size-11 flex-none place-items-center rounded-toggle transition-colors duration-150 hover:bg-ink/8">
                        <Icon name="close" />
                    </button>
                </span>
            </div>
            {!isError && (
                <span aria-hidden="true" className="toast-track absolute inset-x-0 bottom-0 h-1.25 overflow-clip rounded-b-toggle">
                    <span className="toast-timer block h-full" style={{ '--toast-window': `${windowMs}ms` }} onAnimationEnd={onDismiss} />
                </span>
            )}
        </div>
    );
}
