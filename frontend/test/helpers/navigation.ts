// Where the code under test sends the reader: router pushes (next/navigation is stubbed) and full page loads
// (window.location.assign is replaced). Call trackNavigations() after the DOM is registered, before each test.

import { mock } from 'bun:test';
import { useSyncExternalStore } from 'react';

export const navigations: string[] = [];

// Those of `navigations` that took the last page's place (router.replace): Back never leads to it again.
export const replacements: string[] = [];

// Only the full page loads (window.location.assign), apart from router pushes.
export const fullLoads: string[] = [];

// How many times router.refresh() was called.
export const refreshes = { count: 0 };

// How many times router.back() was called.
export const backs = { count: 0 };

// What useSearchParams() answers; a test sets it (new URLSearchParams(...)) before rendering.
export const search = { params: new URLSearchParams() };

// What usePathname() answers. A test that sets path.name resets it in its own afterEach (this module is shared across files).
export const path = { name: '/all' };

const searchReaders = new Set<() => void>();

// The rest stays real (notFound, redirect), for the server pages' tests.
const real = await import('next/navigation');

mock.module('next/navigation', () => ({
    ...real,
    useRouter: () => ({ push: record, replace, refresh: () => void (refreshes.count += 1), back: () => void (backs.count += 1) }),
    usePathname: () => path.name,
    useSearchParams: () => useSyncExternalStore(readSearch, () => search.params, () => search.params),
}));

export function trackNavigations(): void {
    navigations.length = 0;
    replacements.length = 0;
    fullLoads.length = 0;
    refreshes.count = 0;
    backs.count = 0;
    search.params = new URLSearchParams();
    path.name = '/all';
    window.location.assign = (url: string | URL) => {
        fullLoads.push(String(url));
        record(url);
    };
}

// From here on useSearchParams() answers what the address says, through pushState, replaceState and Back, as Next's does.
// Gives back a function that ends it.
export function followAddress(): () => void {
    const { pushState, replaceState } = history;

    function read() {
        search.params = new URLSearchParams(window.location.search);
        searchReaders.forEach((draw) => draw());
    }

    history.pushState = (...entry) => {
        pushState.apply(history, entry);
        read();
    };
    history.replaceState = (...entry) => {
        replaceState.apply(history, entry);
        read();
    };
    window.addEventListener('popstate', read);
    read();

    return () => {
        Object.assign(history, { pushState, replaceState });
        window.removeEventListener('popstate', read);
    };
}

function readSearch(draw: () => void): () => void {
    searchReaders.add(draw);

    return () => searchReaders.delete(draw);
}

function replace(url: string | URL): void {
    replacements.push(String(url));
    record(url);
}

function record(url: string | URL): void {
    navigations.push(String(url));
}
