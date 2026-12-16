// Whether shortcuts should say ⌘ instead of Ctrl. False on the server and while hydrating, so both renders agree.

import { useSyncExternalStore } from 'react';

export function useIsApplePlatform(): boolean {
    return useSyncExternalStore(subscribeToNothing, isApplePlatform, () => false);
}

// The platform never changes while the page is open.
function subscribeToNothing() {
    return () => {};
}

function isApplePlatform() {
    return /Mac|iPhone|iPad/.test(navigator.platform);
}
