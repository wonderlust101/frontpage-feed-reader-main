'use client';

// Toasts sit at the workspace's foot and move into the phone drawer, or Add Feed's topics, while open: a modal <dialog> sits in
// the top layer and makes the rest of the page inert, so Undo would be out of reach. Done is polite, a failed save assertive.

import { createContext, use, useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { ToastProps } from '@/components/feedback/toast';
import { keepInView } from './row-focus';

export type ShellToastElement = ReactElement<ToastProps>;

interface DrawerHost { drawer: HTMLDialogElement | null; setDrawer: (drawer: HTMLDialogElement | null) => void }

const DrawerContext = createContext<DrawerHost | null>(null);

// The shell has one of its own, unless a dialog beside the shell needs it too (the reader's Add Feed): then theirs is one.
export function ShellToastHost({ children }: { children: ReactNode }) {
    const isInside = use(DrawerContext) !== null;
    const [drawer, setDrawer] = useState<HTMLDialogElement | null>(null);

    if (isInside)
        return children;

    return <DrawerContext value={{ drawer, setDrawer }}>{children}</DrawerContext>;
}

// The open drawer (or dialog) registers itself here, and clears itself when it closes.
export function useToastDrawer(): DrawerHost['setDrawer'] | undefined {
    return use(DrawerContext)?.setDrawer;
}

// The regions are always rendered, even when empty, so screen readers announce each new toast. Moving into the drawer
// remounts the toast, which restarts its timer: the reader has just changed view, so they get the full time again.
// `announcement` (a change with no toast of its own) is read from here too, so it is heard wherever the toast would be:
// in the open drawer, with the sidebar hidden or collapsed, and on Settings.
// `bar`: a warning across the workspace's foot; the toast then stands above it.
export function ShellToast({ toast, announcement, bar }: { toast: ShellToastElement | null; announcement?: string; bar?: ReactNode }) {
    const drawer = use(DrawerContext)?.drawer;
    const isError = toast?.props.tone === 'error';
    const holder = useRef<HTMLDivElement>(null);

    // In the drawer the list keeps room above its foot for the toast as tall as it is drawn (it grows with the text, two
    // lines and more at large sizes), so a row focused by the keyboard never sits under it.
    // Marks the drawer while a toast shows in it (its list keeps room for it): an attribute on the drawer, so only it
    // and its own contents restyle when one comes or goes.
    const hasToast = Boolean(toast);

    useEffect(() => {
        if (!drawer)
            return;

        drawer.toggleAttribute('data-toast', hasToast);

        return () => drawer.removeAttribute('data-toast');
    }, [drawer, hasToast]);

    useEffect(() => {
        const node = holder.current;

        if (!drawer || !node)
            return;

        const observer = new ResizeObserver(() => {
            drawer.style.setProperty('--toast-room', `${node.offsetHeight}px`);

            // A dialog that scrolls itself keeps a focused control clear of the message (WCAG 2.4.11).
            if (drawer.hasAttribute('data-scrolls'))
                drawer.style.scrollPaddingBottom = node.offsetHeight > 0 ? `max(7rem, ${Math.ceil(drawer.getBoundingClientRect().bottom - node.getBoundingClientRect().top) + 8}px)` : '';

            // A toast shown after focus moved (a move's, once saved) may come up over the focused row: it's brought clear.
            const focused = document.activeElement;

            if (focused instanceof HTMLElement && drawer.contains(focused) && focused.matches('a[data-row-link]'))
                keepInView(focused);
        });

        observer.observe(node);

        return () => {
            observer.disconnect();
            drawer.style.removeProperty('--toast-room');
            drawer.style.scrollPaddingBottom = '';
        };
    }, [drawer]);

    // On the page, focus scrolled into view stops above a toast (WCAG 2.4.11): Tab through a list never lands under it.
    useEffect(() => {
        const node = holder.current;

        if (drawer || !node)
            return;

        const root = document.documentElement;
        const observer = new ResizeObserver(() => {
            const isShowing = node.offsetHeight > 0;
            const toastTop = node.getBoundingClientRect().top;
            const focused = document.activeElement;

            root.style.scrollPaddingBottom = isShowing ? `${Math.ceil(window.innerHeight - toastTop) + 8}px` : '';

            // A toast that comes up over the focused control brings it clear.
            if (isShowing && focused instanceof HTMLElement && focused.closest('main') && focused.getBoundingClientRect().bottom > toastTop)
                focused.scrollIntoView({ block: 'nearest' });
        });

        observer.observe(node);

        return () => {
            observer.disconnect();
            root.style.scrollPaddingBottom = '';
        };
    }, [drawer]);

    const regions = (
        <>
            <div role="status" className="flex justify-center *:pointer-events-auto">
                {isError ? null : toast}
            </div>
            <div role="alert" className="flex justify-center *:pointer-events-auto">
                {isError ? toast : null}
            </div>
            <p role="status" className="sr-only">
                {announcement}
            </p>
        </>
    );

    // Close, Undo and Try Again take the message away, and what they give the focus to may be the page behind, which is
    // inert: then it goes to the dialog's field.
    function keepFocusIn(dialog: HTMLDialogElement) {
        requestAnimationFrame(() => {
            if (dialog.open && !dialog.contains(document.activeElement))
                dialog.querySelector('input')?.focus();
        });
    }

    // No height of its own, so nothing moves; the message stands over the button at the dialog's foot, as far up as that is
    // (Add Feed's Done, whose row holds the dialog's bottom padding).
    const stuck = drawer && (
        <div className="pointer-events-none sticky bottom-0 z-20 h-0" onClick={() => keepFocusIn(drawer)}>
            <div ref={holder} className="absolute inset-x-0 bottom-6 flex flex-col max-sm:bottom-2 md:bottom-8 short:bottom-3">{regions}</div>
        </div>
    );

    return (
        // Clipped sideways, so a message swiped to the right never widens the page.
        // With a bar it sticks to the foot, the bar in the flow so the page's end is never under it.
        <div className="toast-anchor pointer-events-none sticky bottom-6 z-30 flex-none overflow-x-clip has-[[data-page-bar]]:bottom-0">
            {/* bottom-24 clears the drawer's account row. */}
            {drawer
                ? createPortal(drawer.hasAttribute('data-scrolls') ? stuck : <div ref={holder} className="pointer-events-none absolute inset-x-3 bottom-24 z-10 flex flex-col">{regions}</div>, drawer)
                : <div ref={holder} className="absolute inset-x-4 bottom-0 flex flex-col [.toast-anchor:has([data-page-bar])>&]:bottom-[calc(100%+1rem)]">{regions}</div>}
            {/* Clipped, so a bar slides up from the foot (or a phone's selection bar) without lengthening the page. */}
            <div className="pointer-events-auto overflow-clip">{bar}</div>
        </div>
    );
}
