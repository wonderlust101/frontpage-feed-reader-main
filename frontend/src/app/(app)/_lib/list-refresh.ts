// What the shell knows of the article list on screen: whether there is one, and the refresh of it that failed, so the
// page bar and the list's own header say the same thing.

import { createContext } from 'react';

export interface ListRefresh {
    isListShown: boolean;
    // `from`: when the articles still on screen were read. The `id` stays
    // the same until a refresh works, so a bar closed once stays closed while it keeps failing.
    failure: { id: number; from: string } | null;
    refresh: () => Promise<void>;
}

export const ListRefreshContext = createContext<ListRefresh>({ isListShown: false, failure: null, refresh: async () => {} });
