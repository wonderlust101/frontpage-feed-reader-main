// The reader's place across steps (where Back goes, the row that takes focus, the row a layout change holds) and what each
// list knows of the articles it is missing. One store per reader, made by the shell: opening an article takes its list's page away.

import { createStore } from 'zustand/vanilla';
import type { ShellCommand } from '@/components/app-shell/search/search-results';
import { createStoreContext } from '@/lib/store-context';

// The list's href and the article its row opened (by short id, as every article here); each step moves `shortId`
// along, so Back still leads to the list.
export interface OpenedFrom {
    href: string;
    shortId: string;
}

// The row at the top of the list as its layout changed, its top in the window, and the row that had focus (its title
// takes it back once the row is drawn again).
export interface LayoutAnchor {
    shortId: string;
    top: number;
    focusedId: string | null;
    // The window was scrolled to the very top: nothing to keep in place.
    atTop: boolean;
}

// One reading of a list (its first page's `asOf`) and the articles that arrived since; the list's next reading starts anew.
export interface ListNews {
    asOf: string;
    // How many articles the reader had, all lists together, as this one was read. null: not known, so any look may find some.
    total: number | null;
    // The total its last look that worked was for.
    lookTotal: number | null;
    isDismissed: boolean;
    // The count its button last showed: on Back it is there without coming in, or being read out, again.
    told: number;
    // What Show put in, marked New until read.
    newIds: readonly string[];
}

export interface ReaderNavState {
    openedFrom: OpenedFrom | null;
    setOpenedFrom: (from: OpenedFrom | null) => void;
    steppedTo: string | null;
    setSteppedTo: (id: string | null) => void;
    // The article Back left: the list focuses its row once it shows again.
    returnTo: string | null;
    setReturnTo: (id: string | null) => void;
    // Set by a press in this tab, before the layout changes; the list takes it once it has redrawn, or it goes a frame later.
    layoutAnchor: LayoutAnchor | null;
    captureLayoutAnchor: () => void;
    takeLayoutAnchor: () => LayoutAnchor | null;
    // By the list's query key, hashed.
    listNews: Readonly<Record<string, ListNews>>;
    setListNews: (list: string, news: ListNews) => void;
    // The new articles button on screen, for Ctrl K. null: it isn't up.
    showNews: ShellCommand | null;
    setShowNews: (command: ShellCommand | null) => void;
}

export const { Provider: ReaderNavStoreProvider, useSelect: useReaderNav, useStoreApi: useReaderNavStore } = createStoreContext(createReaderNavStore, 'useReaderNav');

export function createReaderNavStore() {
    return createStore<ReaderNavState>()((set, get) => ({
        openedFrom: null,
        setOpenedFrom: (from) => set({ openedFrom: from }),
        steppedTo: null,
        setSteppedTo: (id) => set({ steppedTo: id }),
        returnTo: null,
        setReturnTo: (id) => set({ returnTo: id }),
        layoutAnchor: null,
        captureLayoutAnchor: () => {
            const anchor = topRow();

            set({ layoutAnchor: anchor });
            // Set in the next frame, a 1 ms timer runs after the 0 ms one TanStack redraws the list on, so an anchor still here
            // is one no list took: a later change, even another tab's, must not move to it.
            requestAnimationFrame(() => setTimeout(() => {
                if (get().layoutAnchor === anchor)
                    set({ layoutAnchor: null });
            }, 1));
        },
        takeLayoutAnchor: () => {
            const anchor = get().layoutAnchor;

            set({ layoutAnchor: null });

            return anchor;
        },
        listNews: {},
        setListNews: (list, news) => set((state) => ({ listNews: { ...state.listNews, [list]: news } })),
        showNews: null,
        setShowNews: (command) => set({ showNews: command }),
    }));
}

// The first row of the list on screen clear of the shell header and its day's sticky heading. None on an article page:
// the reader's own article is no row, and a list Next keeps for Back is hidden, every box empty.
function topRow(): LayoutAnchor | null {
    const focused = shortIdOf(document.activeElement?.closest('[data-layout] article'));

    for (const article of document.querySelectorAll('[data-layout] article')) {
        const { top, height } = article.getBoundingClientRect();
        const headingEnd = article.closest('section')?.querySelector('h2')?.getBoundingClientRect().bottom ?? 0;
        const shortId = shortIdOf(article);

        if (shortId && height > 0 && top >= headingEnd)
            return { shortId, top, focusedId: focused, atTop: window.scrollY === 0 };
    }

    return null;
}

// A row's article short id: its title link's last part.
function shortIdOf(article: Element | null | undefined): string | null {
    const href = article?.querySelector('h3 a')?.getAttribute('href');

    return href ? href.slice(href.lastIndexOf('/') + 1) : null;
}
