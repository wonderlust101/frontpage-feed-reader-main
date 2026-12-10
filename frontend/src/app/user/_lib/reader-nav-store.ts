// Where the reader came from (so Back can go back in history), the article a step went to (its page takes focus) and the
// article Back left (its list row takes focus). One store per reader, made by the shell.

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
    // The article Back left: the list focuses its row once it shows again.
    returnTo: string | null;
    setReturnTo: (id: string | null) => void;
}

export const { Provider: ReaderNavStoreProvider, useStoreApi: useReaderNavStore } = createStoreContext(createReaderNavStore, 'useReaderNav');

function createReaderNavStore() {
    return createStore<ReaderNavState>()((set) => ({
        openedFrom: null,
        setOpenedFrom: (from) => set({ openedFrom: from }),
        steppedTo: null,
        setSteppedTo: (id) => set({ steppedTo: id }),
        returnTo: null,
        setReturnTo: (id) => set({ returnTo: id }),
    }));
}
