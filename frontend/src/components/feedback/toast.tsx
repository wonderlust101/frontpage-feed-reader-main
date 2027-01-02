'use client';

// A short message after an action: what happened, what it happened to, then Undo or Try Again and ×. "done" has a lemon
// sticker and a line that runs down its time (paused on hover or focus); "error" is the same in red, and waits.

import type { Route } from 'next';
import Link from 'next/link';
import { useEffect, type ReactNode } from 'react';
import { buttonClassName } from '@/components/ui/button';
import { Icon, type IconName } from '@/components/ui/icon';
import { isTypingTarget } from '@/lib/typing-target';
import { tokenEasing } from '@/lib/token-easing';
import { useArrival } from './hooks/use-arrival';
import { useSwipeAway } from './hooks/use-swipe-away';
import { MESSAGE_WINDOW_MS } from './toast-queue';

export interface ToastProps {
    tone: 'done' | 'error';
    // What happened: "Deleted" or "Couldn't move".
    lead: string;
    // What it happened to, on one line where room is short (see ToastMessage).
    name?: string;
    // Anything more to say, in full.
    children?: ReactNode;
    // The mark on the done tone's sticker; an error has its own.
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
export function Toast({ tone, lead, name, children, icon = 'undo', disc, onUndo, onRetry, action, onDismiss, windowMs = MESSAGE_WINDOW_MS }: ToastProps) {
    const isError = tone === 'error';
    const swipe = useSwipeAway(onDismiss);
    // An error's sticker knocks once as the message lands.
    const ref = useArrival<HTMLDivElement>((message) => {
        if (isError)
            message.querySelector('[data-disc]')?.animate({ rotate: ['-10deg', '-24deg', '-10deg'], offset: [0, 0.35, 1] }, { duration: 280, delay: 180, easing: tokenEasing('out') });
    });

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
        <div ref={ref} {...swipe} className="toast @container relative w-full max-w-160 rounded-control border-2 border-control-edge bg-workspace text-ui text-ink shadow-slab">
            {/* The buttons move under the words when those would be left too narrow (the largest text, the smallest phones), and on any phone
                for an error with a reason. */}
            <div
                className="flex flex-wrap items-center justify-end gap-x-2.25 gap-y-2 pt-2.5 pr-2 pb-3.25 pl-3 @min-[28em]:gap-x-3.5 @min-[28em]:pr-3.5 @min-[28em]:pl-4"
            >
                {/* Lemon in both themes, or the toast's own field; red with the error mark when it failed. */}
                <span
                    aria-hidden="true"
                    data-disc
                    className={`grid size-7.5 flex-none -rotate-10 place-items-center rounded-full border-[2.5px] border-on-field @min-[28em]:size-8.5 ${isError ? 'bg-destructive text-on-ink' : 'bg-field-lemon text-on-field'}`}
                    style={disc ? { backgroundColor: disc } : undefined}
                >
                    <Icon name={isError ? 'error' : icon} size="inline" className={isError ? 'size-[66%]!' : GLYPHS[icon] ?? GLYPH} />
                </span>
                {/* In the phone drawer, where it shares the height with the list, it shows four lines at most (the live region
                    still reads it all), so a focused row can come up clear of it. */}
                {/* The unseen full stops keep the lines apart for screen readers; `relative` keeps a cut name's own inside the cut. */}
                <p className={`min-w-[min(7rem,100%)] flex-1 ${isError && children ? 'basis-[70%] @min-[28em]:basis-0' : 'basis-0'} text-message-line text-ink-2 [overflow-wrap:anywhere] [dialog_&]:line-clamp-4`}>
                    <b className="block text-balance text-ink type-message">
                        {lead}
                        <span className="sr-only">. </span>
                    </b>
                    {name && (
                        <span dir="auto" title={name} className="relative mt-0.5 line-clamp-2 text-left @min-[28em]:block @min-[28em]:truncate">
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
                        <button type="button" onClick={onRetry} className={OUTLINED}>
                            Try Again
                        </button>
                    )}
                    {action && (
                        <Link href={action.href} className={OUTLINED}>
                            {action.label}
                        </Link>
                    )}
                    <button type="button" aria-label="Close" onClick={onDismiss} className="grid size-11 flex-none place-items-center rounded-toggle transition-colors duration-150 hover:bg-ink/6">
                        <Icon name="close" />
                    </button>
                </span>
            </div>
            {/* The time left; an error's stays full, since it waits to be closed. */}
            <span aria-hidden="true" className={`absolute inset-x-0 bottom-0 h-1.25 overflow-clip rounded-b-toggle ${isError ? 'bg-error' : 'toast-track'}`}>
                {!isError && <span className="toast-timer block h-full" style={{ '--toast-window': `${windowMs}ms` }} onAnimationEnd={onDismiss} />}
            </span>
        </div>
    );
}
