// After a sign-in in another tab the server answers a guest's tab with the reader's pages, which need the reader's shell, and
// Next keeps the guest's from page to page: the page is loaded in full instead. True while that is so: show nothing meanwhile.

import { usePathname } from 'next/navigation';
import { useEffect, useSyncExternalStore } from 'react';
import { hasSignedInSince } from '@/features/auth/signed-out-here';
import { loadPage } from '@/lib/full-page-load';
import { subscribeToNothing } from '@/lib/hooks/use-is-hydrated';

export function useLoadAsReader(): boolean {
    // Each new page asks again.
    const pathname = usePathname();
    const isReader = useSyncExternalStore(subscribeToNothing, hasSignedInSince, () => false);

    useEffect(() => {
        // Without the #: an address with one would only scroll.
        if (isReader)
            loadPage(window.location.pathname + window.location.search);
    }, [isReader, pathname]);

    return isReader;
}
