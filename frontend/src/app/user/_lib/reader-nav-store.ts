// Where the reader came from (so Back can go back in history), the article a step went to (its page takes focus), the
// article Back left (its list row takes focus) and the row a layout change keeps in place. One store per reader, made by the shell.

import { createStore } from 'zustand/vanilla';
import { createStoreContext } from '@/lib/store-context';

// The list's href and the article its row opened; each step moves `itemId` along, so Back still leads to the list.
export interface OpenedFrom {
    href: string;
    itemId: string;
}

// The row at the top of the list as its layout changed, and its top in the window.
export interface LayoutAnchor {
    itemId: string;
    top: number;
}

export interface ReaderNavState {
    openedFrom: OpenedFrom | null;
    setOpenedFrom: (from: OpenedFrom | null) => void;
    steppedTo: string | null;
    setSteppedTo: (id: string | null) => void;
    // The article Back left: the list focuses its row once it shows again.
    returnTo: string | null;
    setReturnTo: (id: string | null) => void;
    // Set by a press in this tab, before the layout changes; the list takes it once it has redrawn.
    layoutAnchor: LayoutAnchor | null;
    captureLayoutAnchor: () => void;
    takeLayoutAnchor: () => LayoutAnchor | null;
}

export const { Provider: ReaderNavStoreProvider, useStoreApi: useReaderNavStore } = createStoreContext(createReaderNavStore, 'useReaderNav');

export function createReaderNavStore() {
    return createStore<ReaderNavState>()((set, get) => ({
        openedFrom: null,
        setOpenedFrom: (from) => set({ openedFrom: from }),
        steppedTo: null,
        setSteppedTo: (id) => set({ steppedTo: id }),
        returnTo: null,
        setReturnTo: (id) => set({ returnTo: id }),
        layoutAnchor: null,
        captureLayoutAnchor: () => set({ layoutAnchor: topRow() }),
        takeLayoutAnchor: () => {
            const anchor = get().layoutAnchor;

            set({ layoutAnchor: null });

            return anchor;
        },
    }));
}

// The first row of the list on screen clear of the shell header and its day's sticky heading. None on an article page:
// the reader's own article is no row, and a list Next keeps for Back is hidden, every box empty.
function topRow(): LayoutAnchor | null {
    for (const article of document.querySelectorAll('[data-layout] article')) {
        const { top, height } = article.getBoundingClientRect();
        const headingEnd = article.closest('section')?.querySelector('h2')?.getBoundingClientRect().bottom ?? 0;
        const href = article.querySelector('h3 a')?.getAttribute('href');

        if (href && height > 0 && top >= headingEnd)
            return { itemId: href.slice(href.lastIndexOf('/') + 1), top };
    }

    return null;
}
