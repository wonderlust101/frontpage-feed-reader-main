// Whether shortcuts should say ⌘ instead of Ctrl. False on the server and while hydrating, so both renders agree.

import { useSyncExternalStore } from 'react';

export function useIsApplePlatform(): boolean {
    return useSyncExternalStore(subscribeToNothing, isApplePlatform, () => false);
}

// The platform never changes while the page is open.
function subscribeToNothing() {
    return () => {};
}

// navigator.platform is deprecated, so: Client Hints where the browser sends a platform, else the user agent.
function isApplePlatform() {
    const platform = navigator.userAgentData?.platform;

    if (platform)
        return platform === 'macOS' || platform === 'iOS';

    return /Mac|iPhone|iPad|iPod/.test(navigator.userAgent);
}
