'use client';

// A short message after an action, on paper with the menus' 1.5px edge (grey in dark), on the slab. "done" leads with a Lemon sticker and offers
// Undo while a line runs down the time left (paused on hover or focus); "error" takes a red edge, offers Try again and waits.

import type { Route } from 'next';
import Link from 'next/link';
import { useEffect, type ReactNode } from 'react';
import { isTypingTarget } from '@/lib/typing-target';
import { Icon, type IconName } from '@/components/ui/icon';

export interface ToastProps {
    tone: 'done' | 'error';
    // What happened, in bold before the message: "Deleted." or "Not saved.".
    lead: string;
    children: ReactNode;
    // The message as screen readers hear it, where the shown one cuts a long name.
    spoken?: string;
    // The mark on the done tone's sticker; an error always shows the error icon.
    icon?: IconName;
    // The sticker's field in place of Lemon, as CSS (see ToastMessage).
    disc?: string;
    onUndo?: () => void;
    onRetry?: () => void;
    action?: { label: string; href: Route };
    onDismiss: () => void;
    // How long Undo lasts, when it isn't the full window (a toast coming back with the time it had left).
    windowMs?: number;
}

const ACTION_CLASSES = 'flex h-9 flex-none items-center gap-2 rounded-toggle px-3 font-semibold pointer-coarse:h-11 underline decoration-1 underline-offset-4 hover:decoration-2';

// Long enough for a keyboard or screen-reader user to reach Undo; the pause on focus covers anyone slower (WCAG 2.2.1).
export const UNDO_WINDOW_MS = 10_000;

// Place it in a live region (the app shell's: polite for done, an alert for an error), so screen readers hear it.
// Important, over the icon's own size-4 (later in the built CSS), so a glyph fills 14px of the sticker's 20px inside. A glyph
// whose ink sits off the sticker's centre (measured) moves back by its offset; the feed glyph, which grows from its
// bottom-left corner, is 12px and nudged up and right so it looks centred and clears the ring by about 3px.
const GLYPH = 'size-3.5!';
const GLYPHS: Partial<Record<IconName, string>> = {
    feed: 'size-3! translate-x-[0.75px] -translate-y-[0.75px]',
    categories: `${GLYPH} translate-x-[0.5px] translate-y-[0.5px]`,
    'mark-all-read': `${GLYPH} -translate-x-[0.5px] -translate-y-[0.5px]`,
    'sign-out': `${GLYPH} translate-x-px`,
};

export function Toast({ tone, lead, children, spoken, icon = 'undo', disc, onUndo, onRetry, action, onDismiss, windowMs = UNDO_WINDOW_MS }: ToastProps) {
    const isError = tone === 'error';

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
        // Undo and Dismiss move under the message when it would be left narrower than 10rem (a phone with large text), so
        // neither is cut off.
        // Both tones take a 1.5px edge, the menus' on done and red on error, so swapping one for the other moves nothing.
        <div
            className={`toast relative flex min-h-12 w-full max-w-xl flex-wrap items-center gap-x-3 gap-y-1 overflow-hidden rounded-control border-[1.5px] bg-workspace py-2 pr-1.5 pl-3.5 text-ui text-ink shadow-slab ${isError ? 'border-error' : 'border-control-edge'}`}
        >
            {isError ? (
                <Icon name="error" className="text-error" />
            ) : (
                // Lemon in both themes (or the toast's own field), ringed in ink so it stands off the toast.
                <span className="grid size-6.5 flex-none -rotate-10 place-items-center rounded-full border-[3px] border-ink bg-field-lemon text-on-field" style={disc ? { backgroundColor: disc } : undefined}>
                    <Icon name={icon} size="inline" className={GLYPHS[icon] ?? GLYPH} />
                </span>
            )}
            {/* Two names a reader typed ("Filed X under Y") wrap anywhere rather than run past the toast's edge. In the phone
                drawer, where it shares the height with the list, it shows three lines at most (the live region still reads it
                all), so a focused row can come up clear of it. */}
            <p className="min-w-[min(10rem,100%)] flex-1 basis-0 font-medium [overflow-wrap:anywhere] [dialog_&]:line-clamp-3">
                <b className={`font-bold ${isError ? 'text-error' : ''}`}>{lead}</b>{' '}
                {spoken && spoken !== children ? (
                    <>
                        <span aria-hidden="true">{children}</span>
                        <span className="sr-only">{spoken}</span>
                    </>
                ) : (
                    children
                )}
                {/* The shortcut needs a keyboard, so touch screens don't hear about it. */}
                {onUndo && <span className="sr-only pointer-coarse:hidden"> Press Control or Command Z to undo.</span>}
            </p>
            <span className="ml-auto flex flex-none items-center gap-3">
                {onUndo && <ToastAction icon="undo" label="Undo" shortcut={{ keys: 'Control+Z Meta+Z', hint: 'Ctrl or ⌘ + Z' }} onClick={onUndo} />}
                {onRetry && <ToastAction icon="refresh" label="Try again" onClick={onRetry} />}
                {action && (
                    <Link href={action.href} className={ACTION_CLASSES}>
                        {action.label}
                    </Link>
                )}
                <button
                    type="button"
                    onClick={onDismiss}
                    className="grid size-9 flex-none place-items-center rounded-toggle hover:bg-ink/8 pointer-coarse:size-11"
                >
                    <Icon name="close" size="action" label="Dismiss" />
                </button>
            </span>
            {!isError && (
                <span aria-hidden="true" className="toast-track absolute inset-x-0 bottom-0 h-[5px]">
                    <span className="toast-timer block h-full" style={{ '--toast-window': `${windowMs}ms` }} onAnimationEnd={onDismiss} />
                </span>
            )}
        </div>
    );
}

interface ToastActionProps {
    icon: IconName;
    label: string;
    // Shown on hover, since the shortcut works from anywhere on the page.
    shortcut?: { keys: string; hint: string };
    onClick: () => void;
}

function ToastAction({ icon, label, shortcut, onClick }: ToastActionProps) {
    return (
        <button
            type="button"
            onClick={onClick}
            title={shortcut?.hint}
            aria-keyshortcuts={shortcut?.keys}
            className={ACTION_CLASSES}
        >
            <Icon name={icon} size="inline" />
            {label}
        </button>
    );
}
