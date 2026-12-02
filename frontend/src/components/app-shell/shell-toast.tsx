'use client';

// Toasts sit at the foot of the workspace. While the phone drawer is open they move into it, above its account row: a
// modal <dialog> is drawn in the top layer, above any z-index, and leaves the rest of the page inert, so Undo would be
// out of reach. A done toast is announced politely, a failed save at once.

import { createContext, use, useState, type ReactElement, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { ToastProps } from '@/components/ui/toast';

export type ShellToastElement = ReactElement<ToastProps>;

type DrawerHost = { drawer: HTMLDialogElement | null; setDrawer: (drawer: HTMLDialogElement | null) => void };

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
        return createPortal(<div className="pointer-events-none absolute inset-x-3 bottom-24 z-10 flex flex-col">{regions}</div>, drawer);

    return (
        <div className="toast-anchor pointer-events-none sticky bottom-6 z-30 h-0 flex-none">
            <div className="absolute inset-x-4 bottom-0 flex flex-col">{regions}</div>
        </div>
    );
}
