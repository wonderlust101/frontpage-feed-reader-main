'use client';

// Toasts sit at the foot of the workspace. While the phone drawer is open they move into it: a modal <dialog> is
// drawn in the top layer, above any z-index, and leaves the rest of the page inert, so Undo would be out of reach.

import { createContext, use, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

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

// Always rendered, even when empty, so screen readers announce each new toast. Moving into the drawer remounts the
// toast, which restarts its timer: the reader has just changed view, so they get the full time again.
export function ShellToast({ toast }: { toast: ReactNode }) {
    const drawer = use(DrawerContext)?.drawer;

    if (drawer) {
        return createPortal(
            <div role="status" className="pointer-events-none absolute inset-x-3 bottom-4 z-10 flex justify-center *:pointer-events-auto">
                {toast}
            </div>,
            drawer,
        );
    }

    return (
        <div role="status" className="pointer-events-none sticky bottom-6 z-30 h-0 flex-none">
            <div className="absolute inset-x-4 bottom-0 flex justify-center *:pointer-events-auto">{toast}</div>
        </div>
    );
}
