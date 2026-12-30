// The search palette's results as plain data, grouped and numbered, so the palette only has to draw them.

import type { Route } from 'next';
import { feedInitial } from '@/components/ui/feed-tile';
import type { IconName } from '@/components/ui/icon';
import { firstLetter } from '@/lib/first-letter';
import type { ShellCategory, ShellView } from '../nav-entries';

export interface SearchResults {
    articles: { href: Route; title: string; source: string; time: string }[];
    sources: SearchSource[];
}

// `color`: a feed's category colour, for its tile (the sidebar's), drawn with its icon when it has one; without one, the
// source leads with its letter.
export interface SearchSource { href: Route; name: string; detail: string; categoryHref: string; color?: string; iconUrl?: string | null }

export type SearchFn = (query: string, categoryHref: string | null) => SearchResults;

// What search finds beyond the reader's own: the shell reads it once `want` says something is typed.
export interface DiscoverSearch {
    want: () => void;
    find: (query: string) => { address?: ShellCommand; feeds: Omit<SearchSource, 'categoryHref'>[]; isLoading: boolean };
}

// Something to do rather than somewhere to go (Add feed): run from the palette, which closes first. Its group already says
// "Actions", so it has a second line only when that says something (`detail`).
export interface ShellCommand { label: string; icon: IconName; detail?: string; keywords?: string[]; run: () => void }

interface ResultBase {
    title: string;
    // '' for none.
    detail: string;
    aside?: string;
    locked?: boolean;
    lead: { icon: IconName } | { color: string } | { initial: string } | { tile: string; color: string; iconUrl?: string | null };
}

type UnnumberedOption = ResultBase & ({ href: Route } | { run: () => void });

// `index`: the position in the whole list, across groups, which the active row and its element id use.
export type ResultOption = UnnumberedOption & { index: number };

export interface ResultGroup { label: string; options: ResultOption[] }

interface ResultInput {
    query: string;
    commands: ShellCommand[];
    views: ShellView[];
    categories: ShellCategory[];
    sources: SearchSource[];
    discover?: Omit<SearchSource, 'categoryHref'>[];
    searchResults: SearchResults | null;
    scopeHref: string | null;
    currentCategoryHref: string | null;
}

// Groups with no options are left out. `searchResults` (from the shell's `search`) replaces the plain `sources` list when given.
export function buildResultGroups(input: ResultInput): ResultGroup[] {
    const { query, commands, views, categories, sources, discover = [], searchResults, scopeHref, currentCategoryHref } = input;

    const needle = query.trim().toLowerCase();

    const commandOptions: UnnumberedOption[] = commands
        .filter((command) => [command.label, ...(command.keywords ?? [])].some((word) => word.toLowerCase().includes(needle)))
        .map((command) => ({ run: command.run, title: command.label, detail: command.detail ?? '', lead: { icon: command.icon } }));

    // Found by a keyword rather than its name, a view says which, so the reader sees why it came up.
    function viewDetail(view: ShellView): string {
        const detail = view.preview ? 'View · with an account' : (view.detail ?? 'View');
        const keyword = needle && !view.label.toLowerCase().includes(needle) ? view.keywords?.find((word) => word.toLowerCase().includes(needle)) : undefined;

        return keyword ? `${detail} · matches “${keyword}”` : detail;
    }

    const viewOptions: UnnumberedOption[] = views
        .filter((view) => [view.label, ...(view.keywords ?? [])].some((word) => word.toLowerCase().includes(needle)))
        .map((view) => ({
            href: view.href,
            title: view.label,
            detail: viewDetail(view),
            locked: Boolean(view.preview),
            lead: { icon: view.icon },
        }));

    const categoryOptions: UnnumberedOption[] = categories
        .filter((category) => category.name.toLowerCase().includes(needle))
        .map((category) => ({ href: category.href, title: category.name, detail: 'Category', lead: category.icon ? { icon: category.icon } : { color: category.color } }));

    const articleOptions: UnnumberedOption[] = (searchResults?.articles ?? []).map((article) => ({
        href: article.href,
        title: article.title,
        detail: article.source,
        aside: article.time,
        lead: { initial: firstLetter(article.source) },
    }));

    const matchedSources = searchResults
        ? searchResults.sources
        : sources.filter((source) => needle && source.name.toLowerCase().includes(needle) && (!scopeHref || source.categoryHref === scopeHref));

    // The current category's sources come first; the sort is stable, so the rest keep their order.
    const sourceOptions: UnnumberedOption[] = [...matchedSources]
        .sort((a, b) => Number(b.categoryHref === currentCategoryHref) - Number(a.categoryHref === currentCategoryHref))
        .map(sourceOption);

    const unnumbered = [
        { label: 'Actions', options: commandOptions },
        // A guest's account-only views come last, so the places they can open lead.
        { label: 'Go To', options: [...viewOptions.filter((option) => !option.locked), ...categoryOptions, ...viewOptions.filter((option) => option.locked)] },
        { label: 'Articles', options: articleOptions },
        { label: 'Feeds', options: sourceOptions },
        { label: 'On Discover', options: discover.map(sourceOption) },
    ];

    let nextIndex = 0;
    const groups: ResultGroup[] = [];

    for (const group of unnumbered) {
        if (group.options.length === 0)
            continue;

        const options = group.options.map((option) => ({ ...option, index: nextIndex++ }));

        groups.push({ label: group.label, options });
    }

    return groups;
}

function sourceOption(source: Omit<SearchSource, 'categoryHref'>): UnnumberedOption {
    return {
        href: source.href,
        title: source.name,
        detail: source.detail,
        lead: source.color ? { tile: feedInitial(source.name), color: source.color, iconUrl: source.iconUrl } : { initial: firstLetter(source.name) },
    };
}
