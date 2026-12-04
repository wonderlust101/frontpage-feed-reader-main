'use client';

// The URL reaches the shell through ShellPathname, so a fallback can render without it: on a route whose params aren't
// known at build time (/user/c/[categoryId]), usePathname suspends while prerendering. No provider means no current entry.

import { usePathname } from 'next/navigation';
import { createContext, use, type ReactNode } from 'react';
import { shellPlace, type ShellCategory, type ShellPlace, type ShellView } from './nav-entries';

const PathnameContext = createContext<string | null>(null);

const NO_PLACE: ShellPlace = { section: null, category: null };

export function ShellPathname({ children }: { children: ReactNode }) {
    return <PathnameContext value={usePathname()}>{children}</PathnameContext>;
}

export function useShellPlace(homeHref: string, sections: ShellView[], categories: ShellCategory[]): ShellPlace {
    const pathname = use(PathnameContext);

    if (pathname === null)
        return NO_PLACE;

    return shellPlace(
        pathname,
        homeHref,
        sections.map((section) => section.href),
        categories.map((category) => category.href),
    );
}
