// Whether the sidebar keeps Uncategorized's row: once shown (it holds feeds, or its own page is open) it stays, at 0 if
// need be, until the next full load, so filing its last feed or leaving its page never moves the rows below it (E5).

import { useState } from 'react';

export function useKeepsUncategorized(hasFeeds: boolean, isOnItsPage: boolean): boolean {
    const isShown = hasFeeds || isOnItsPage;
    const [hasShown, setHasShown] = useState(isShown);

    if (isShown && !hasShown)
        setHasShown(true);

    return hasShown || isShown;
}
