'use client';

// The shell's data for its header, sidebar and drawer, given once (by AppShell, or a demo), with the place the URL names
// worked out once: the three parts read it here instead of each taking the same props.

import type { Route } from 'next';
import { usePathname } from 'next/navigation';
import { createContext, use, type ReactNode } from 'react';
import { shellEntries, shellPlace, type RailPlace, type ShellCategory, type ShellPlace, type ShellPreview, type ShellView } from './nav-entries';

export interface ShellData {
    homeHref: Route;
    sections: ShellView[];
    previews: ShellPreview[];
    categories: ShellCategory[];
    // Pinned categories and feeds, above the categories in the sidebar and the drawer (see CategoryList).
    pinned: ShellCategory[];
    // What the sidebar and the drawer list: the categories (ShellCategoryList), or Settings' pages.
    nav: ReactNode;
    foot?: ReactNode;
    // What the closed sidebar's rail lists in place of All items and the categories (Settings' pages), and which is current:
    // `label` names its navigation, `back` (the way out) leads, set apart from the places by a rule.
    rail?: { label: string; back?: RailPlace; places: RailPlace[]; current: string | null };
}

// `entries`: the categories and the pins as one list, which the place is found in.
export interface ShellContextValue extends ShellData {
    entries: ShellCategory[];
    place: ShellPlace;
}

const ShellContext = createContext<ShellContextValue | null>(null);

const PathnameContext = createContext<string | null>(null);

const NO_PLACE: ShellPlace = { section: null, category: null };

// Inside ShellPathname for a place; without it (a fallback shell that mustn't read the URL) there is none.
export function ShellProvider({ children, ...data }: ShellData & { children: ReactNode }) {
    const entries = shellEntries(data.categories, data.pinned);
    const place = useShellPlace(data.homeHref, data.sections, entries);

    return <ShellContext value={{ ...data, entries, place }}>{children}</ShellContext>;
}

export function useShell(): ShellContextValue {
    const shell = use(ShellContext);

    if (!shell)
        throw new Error('useShell needs a ShellProvider');

    return shell;
}

// The URL comes in here rather than through usePathname in the shell: on /user/c/[categoryId] that suspends while prerendering.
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
