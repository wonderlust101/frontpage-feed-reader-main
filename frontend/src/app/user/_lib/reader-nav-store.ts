// Where the reader came from (the list whose row was clicked, so Back can go back in history and keep its scroll), and
// the article a Next or previous stepped to, whose page then takes focus. One store per reader, made by the shell.

import { createStore } from 'zustand/vanilla';
import { createStoreContext } from '@/lib/store-context';

export interface ReaderNavState {
    openedFrom: string | null;
    setOpenedFrom: (href: string | null) => void;
    steppedTo: string | null;
    setSteppedTo: (id: string | null) => void;
}

export const { Provider: ReaderNavStoreProvider, useStoreApi: useReaderNavStore } = createStoreContext(createReaderNavStore, 'useReaderNav');

function createReaderNavStore() {
    return createStore<ReaderNavState>()((set) => ({
        openedFrom: null,
        setOpenedFrom: (href) => set({ openedFrom: href }),
        steppedTo: null,
        setSteppedTo: (id) => set({ steppedTo: id }),
    }));
}
