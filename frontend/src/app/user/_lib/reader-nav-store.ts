// Where the reader came from: the list a row's title was clicked in, so the reader's Back can go back in history (and
// keep the list's scroll) instead of opening the list at the top. One store per reader, made by the shell.

import { createStore } from 'zustand/vanilla';
import { createStoreContext } from '@/lib/store-context';

export interface ReaderNavState {
    openedFrom: string | null;
    setOpenedFrom: (href: string | null) => void;
}

export const { Provider: ReaderNavStoreProvider, useStoreApi: useReaderNavStore } = createStoreContext(createReaderNavStore, 'useReaderNav');

function createReaderNavStore() {
    return createStore<ReaderNavState>()((set) => ({
        openedFrom: null,
        setOpenedFrom: (href) => set({ openedFrom: href }),
    }));
}
