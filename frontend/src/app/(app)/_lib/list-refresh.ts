// What the shell knows of the article list on screen: whether there is one, and the refresh of it that failed, so the
// yellow bar and the list's own header say the same thing.

import { createContext } from 'react';

export interface ListRefresh {
    isListShown: boolean;
    // `from`: when the articles still on screen were read. A new `id` for each failure, so closing one hides only that one.
    failure: { id: number; from: string } | null;
    refresh: () => Promise<void>;
}

export const ListRefreshContext = createContext<ListRefresh>({ isListShown: false, failure: null, refresh: async () => {} });
