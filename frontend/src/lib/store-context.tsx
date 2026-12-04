'use client';

// A Zustand store per provider, handed down through a context, never made at module level: on the server a
// module-level store would be shared by every request, and here each reader's view gets its own.

import { createContext, use, useState, type ReactNode } from 'react';
import { useStore, type StoreApi } from 'zustand';

// A store that needs nothing to start takes no `init`.
type ProviderProps<I> = { children: ReactNode } & ([I] extends [undefined] ? { init?: undefined } : { init: I });

export function createStoreContext<S, I = undefined>(create: (init: I) => StoreApi<S>, name: string) {
    const StoreContext = createContext<StoreApi<S> | null>(null);

    // One store for as long as this provider is mounted (and while Next keeps its route alive, hidden).
    function Provider({ init, children }: ProviderProps<I>) {
        // `init` is typed by ProviderProps: present exactly when the store needs one.
        const [store] = useState(() => create(init as I));

        return <StoreContext value={store}>{children}</StoreContext>;
    }

    // For handlers and async work: getState() reads the state as it is then, not as the last render saw it.
    function useStoreApi(): StoreApi<S> {
        const store = use(StoreContext);

        if (!store)
            throw new Error(`${name} is only for use inside its provider`);

        return store;
    }

    // A component redraws only when its pick changes; pick one value, or wrap a multi-value pick in useShallow.
    function useSelect<T>(selector: (state: S) => T): T {
        return useStore(useStoreApi(), selector);
    }

    return { Provider, useSelect, useStoreApi };
}
