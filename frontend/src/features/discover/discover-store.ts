// What a visit to Discover remembers, above its page: the page is drawn anew each time (app/(app)/_components/each-visit.tsx), and Back must
// still find the same stickers pressed on and the same categories open. Here rather than in the app folder, as CategoryPanel reads it.

import { createStore } from 'zustand/vanilla';
import { createStoreContext } from '@/lib/store-context';

export interface DiscoverState {
    // The categories in the middle of the screen, the one being read first: two where they share a row.
    current: readonly string[];
    // Where the reader has been: their stickers are pressed on, and stay on.
    pressed: readonly string[];
    unfolded: readonly string[];
    // The window's scroll after a jump, which keeps its goal marked until the reader scrolls on.
    heldAt: number | null;
    // The story opened last, and how far down the window its title was.
    leftFrom: { href: string; top: number } | null;
    actions: {
        read: (ids: readonly string[]) => void;
        hold: (ids: readonly string[], scrollY: number) => void;
        letGo: () => void;
        toggle: (id: string) => void;
        leave: (from: { href: string; top: number }) => void;
    };
}

export const {
    Provider: DiscoverStoreProvider,
    useSelect: useDiscover,
    useStoreApi: useDiscoverStore,
} = createStoreContext(createDiscoverStore, 'useDiscover');

export function createDiscoverStore() {
    return createStore<DiscoverState>()((set) => ({
        current: [],
        pressed: [],
        unfolded: [],
        heldAt: null,
        leftFrom: null,
        actions: {
            read: (ids) => set((state) => reading(state, ids)),
            hold: (ids, scrollY) => set((state) => ({ ...reading(state, ids), heldAt: scrollY })),
            letGo: () => set({ heldAt: null }),
            toggle: (id) => set(({ unfolded }) => ({ unfolded: unfolded.includes(id) ? unfolded.filter((open) => open !== id) : [...unfolded, id] })),
            leave: (from) => set({ leftFrom: from }),
        },
    }));
}

// The same state for the same categories, so nothing draws again for them.
function reading(state: DiscoverState, ids: readonly string[]): Partial<DiscoverState> {
    if (ids.join() === state.current.join())
        return state;

    return { current: ids, pressed: [...state.pressed, ...ids.filter((id) => !state.pressed.includes(id))] };
}
