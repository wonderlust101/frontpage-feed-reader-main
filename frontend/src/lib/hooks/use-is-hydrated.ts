// False on the server and in the hydration paint, true from then on: what only the browser knows (a guest's counts, worked
// out after mount) waits for it, so a page that hydrates late still paints first what the server sent.

import { useSyncExternalStore } from 'react';

export function useIsHydrated(): boolean {
    return useSyncExternalStore(subscribeToNothing, () => true, () => false);
}

function subscribeToNothing() {
    return () => {};
}
