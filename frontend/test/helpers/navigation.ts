// Where the code under test sends the reader: router pushes (next/navigation is stubbed) and full page loads
// (window.location.assign is replaced). Call trackNavigations() after the DOM is registered, before each test.

import { mock } from 'bun:test';

export const navigations: string[] = [];

// Only the full page loads (window.location.assign), apart from router pushes.
export const fullLoads: string[] = [];

mock.module('next/navigation', () => ({
    useRouter: () => ({ push: record, replace: record, refresh: () => {} }),
    usePathname: () => '/user',
}));

export function trackNavigations(): void {
    navigations.length = 0;
    fullLoads.length = 0;
    window.location.assign = (url: string | URL) => {
        fullLoads.push(String(url));
        record(url);
    };
}

function record(url: string | URL): void {
    navigations.push(String(url));
}
