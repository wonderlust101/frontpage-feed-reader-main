'use client';

// Toasts sit at the foot of the workspace. While the phone drawer is open they move into it, above its account row: a
// modal <dialog> is drawn in the top layer, above any z-index, and leaves the rest of the page inert, so Undo would be
// out of reach. A done toast is announced politely, a failed save at once.

import { createContext, use, useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { ToastProps } from '@/components/feedback/toast';
import { keepInView } from './category-list';

export type ShellToastElement = ReactElement<ToastProps>;

interface DrawerHost { drawer: HTMLDialogElement | null; setDrawer: (drawer: HTMLDialogElement | null) => void }

const DrawerContext = createContext<DrawerHost | null>(null);

export function ShellToastHost({ children }: { children: ReactNode }) {
    const [drawer, setDrawer] = useState<HTMLDialogElement | null>(null);

    return <DrawerContext value={{ drawer, setDrawer }}>{children}</DrawerContext>;
}

// The open drawer registers itself here, and clears itself when it closes.
export function useToastDrawer(): DrawerHost['setDrawer'] | undefined {
    return use(DrawerContext)?.setDrawer;
}

// The regions are always rendered, even when empty, so screen readers announce each new toast. Moving into the drawer
// remounts the toast, which restarts its timer: the reader has just changed view, so they get the full time again.
// `announcement` (a change with no toast of its own) is read from here too, so it is heard wherever the toast would be:
// in the open drawer, with the sidebar hidden or collapsed, and on Settings.
export function ShellToast({ toast, announcement }: { toast: ShellToastElement | null; announcement?: string }) {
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

            // A toast shown after focus moved (a move's, once saved) may come up over the focused row: it's brought clear.
            const focused = document.activeElement;

            if (focused instanceof HTMLElement && drawer.contains(focused) && focused.matches('a[data-row-link]'))
                keepInView(focused);
        });

        observer.observe(node);

        return () => {
            observer.disconnect();
            drawer.style.removeProperty('--toast-room');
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

    // bottom-24 clears the drawer's account row.
    if (drawer)
        return createPortal(<div ref={holder} className="pointer-events-none absolute inset-x-3 bottom-24 z-10 flex flex-col">{regions}</div>, drawer);

    return (
        <div className="toast-anchor pointer-events-none sticky bottom-6 z-30 h-0 flex-none">
            <div className="absolute inset-x-4 bottom-0 flex flex-col">{regions}</div>
        </div>
    );
}
