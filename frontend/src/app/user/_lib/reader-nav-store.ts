// Where the reader came from (the list whose row was clicked, so Back can go back in history and keep its scroll), and
// the article a Next or previous stepped to, whose page then takes focus. One store per reader, made by the shell.

import { createStore } from 'zustand/vanilla';
import { createStoreContext } from '@/lib/store-context';

// The list's href and the article its row opened; each step moves `itemId` along, so Back still leads to the list.
export interface OpenedFrom {
    href: string;
    itemId: string;
}

export interface ReaderNavState {
    openedFrom: OpenedFrom | null;
    setOpenedFrom: (from: OpenedFrom | null) => void;
    steppedTo: string | null;
    setSteppedTo: (id: string | null) => void;
}

export const { Provider: ReaderNavStoreProvider, useStoreApi: useReaderNavStore } = createStoreContext(createReaderNavStore, 'useReaderNav');

function createReaderNavStore() {
    return createStore<ReaderNavState>()((set) => ({
        openedFrom: null,
        setOpenedFrom: (from) => set({ openedFrom: from }),
        steppedTo: null,
        setSteppedTo: (id) => set({ steppedTo: id }),
    }));
}
