// Where the code under test sends the reader: router pushes (next/navigation is stubbed) and full page loads
// (window.location.assign is replaced). Call trackNavigations() after the DOM is registered, before each test.

import { mock } from 'bun:test';

export const navigations: string[] = [];

// Only the full page loads (window.location.assign), apart from router pushes.
export const fullLoads: string[] = [];

// How many times router.refresh() was called.
export const refreshes = { count: 0 };

// How many times router.back() was called.
export const backs = { count: 0 };

// What useSearchParams() answers; a test sets it (new URLSearchParams(...)) before rendering.
export const search = { params: new URLSearchParams() };

mock.module('next/navigation', () => ({
    useRouter: () => ({ push: record, replace: record, refresh: () => void (refreshes.count += 1), back: () => void (backs.count += 1) }),
    usePathname: () => '/user',
    useSearchParams: () => search.params,
}));

export function trackNavigations(): void {
    navigations.length = 0;
    fullLoads.length = 0;
    refreshes.count = 0;
    backs.count = 0;
    search.params = new URLSearchParams();
    window.location.assign = (url: string | URL) => {
        fullLoads.push(String(url));
        record(url);
    };
}

function record(url: string | URL): void {
    navigations.push(String(url));
}
