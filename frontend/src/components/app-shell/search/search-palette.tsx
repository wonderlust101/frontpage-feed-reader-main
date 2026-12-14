'use client';

// Search, the shell's one global utility: Ctrl/Cmd + K or the toolbar button opens a native modal <dialog> that both
// searches and navigates. "Search in" sits in the query's row, or a phone's always-there second row: results never move.

import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, useSyncExternalStore, type KeyboardEvent, type MouseEvent } from 'react';
import { FeedTile } from '@/components/ui/feed-tile';
import { Icon } from '@/components/ui/icon';
import type { ShellCategory, ShellView } from '../nav-entries';
import { FieldDot } from '../nav-row';
import { matchParts } from './search-match';
import { buildResultGroups, type ResultGroup, type ResultOption, type SearchFn, type SearchSource, type ShellCommand } from './search-results';

interface SearchPaletteProps {
    commands?: ShellCommand[];
    views: ShellView[];
    categories: ShellCategory[];
    sources?: SearchSource[];
    search?: SearchFn;
    currentCategoryHref: string | null;
    // Called with the page's href after a result's link is opened (the reader focuses its heading).
    onJump?: (href: string) => void;
}

interface PaletteTriggerProps {
    shortcut: string;
    onOpen: () => void;
}

interface ScopeSelectProps {
    id: string;
    isShown: boolean;
    categories: ShellCategory[];
    scopeHref: string | null;
    onChange: (scopeHref: string | null) => void;
}

interface ResultListProps {
    group: ResultGroup;
    listId: string;
    query: string;
    activeIndex: number;
    onOpen: (option: ResultOption) => void;
    onActivate: (index: number) => void;
}

interface NoResultsProps {
    query: string;
    scopeHref: string | null;
    canSearchArticles: boolean;
    onSearchEverywhere: () => void;
}

// Focus stays in the field, so the highlighted result draws the two-tone ring inside its edge, as the reader's bars do.
const ACTIVE_RESULT =
    'bg-ground-2 outline-2 -outline-offset-[5px] outline-(--color-focus) shadow-[inset_0_0_0_5px_var(--color-focus-halo)] forced-colors:-outline-offset-2 forced-colors:outline-[Highlight]';

export function SearchPalette({ commands = [], views, categories, sources = [], search, currentCategoryHref, onJump }: SearchPaletteProps) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const router = useRouter();
    const listId = useId();
    const scopeId = useId();
    const isMac = useSyncExternalStore(subscribeToNothing, isApplePlatform, () => false);
    const [query, setQuery] = useState('');
    const [scopeHref, setScopeHref] = useState<string | null>(null);
    const [activeIndex, setActiveIndex] = useState(0);

    const trimmedQuery = query.trim();
    const searchResults = search && trimmedQuery ? search(trimmedQuery, scopeHref) : null;
    const groups = buildResultGroups({ query, commands, views, categories, sources, searchResults, scopeHref, currentCategoryHref });
    const options = groups.flatMap((group) => group.options);

    // The list can shrink under a kept index (a new scope), so the active row is clamped to it.
    const activePosition = Math.min(activeIndex, options.length - 1);
    const activeOption = options[activePosition];
    const shortcut = isMac ? '⌘K' : 'Ctrl K';

    useEffect(() => {
        function openOnShortcut(event: globalThis.KeyboardEvent) {
            if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
                event.preventDefault();
                openPalette();
            }
        }

        window.addEventListener('keydown', openOnShortcut);

        return () => window.removeEventListener('keydown', openOnShortcut);
    }, []);

    // Selects the last query, so typing starts a new search.
    function openPalette() {
        dialogRef.current?.showModal();
        inputRef.current?.select();
    }

    function openResult(option: ResultOption) {
        dialogRef.current?.close();

        if ('run' in option)
            option.run();
        else {
            router.push(option.href);
            onJump?.(option.href);
        }
    }

    // Arrow keys wrap at either end.
    function moveOrOpen(event: KeyboardEvent<HTMLInputElement>) {
        if (options.length === 0)
            return;

        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();

            const step = event.key === 'ArrowDown' ? 1 : -1;

            const next = (activePosition + step + options.length) % options.length;

            setActiveIndex(next);
            document.getElementById(`${listId}-${next}`)?.scrollIntoView({ block: 'nearest' });
        } else if (event.key === 'Enter' && activeOption) {
            event.preventDefault();
            openResult(activeOption);
        }
    }

    // The input is first and the last visible control is last; Tab wraps between them, so focus never leaves for the page behind.
    function keepTabInside(event: KeyboardEvent<HTMLDialogElement>) {
        if (event.key !== 'Tab' || event.nativeEvent.isComposing)
            return;

        const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('input, select, button')).filter(
            (control) => !control.closest('[inert]') && control.checkVisibility?.() !== false,
        );
        const first = controls[0];
        const last = controls.at(-1);

        if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first?.focus();
        }
    }

    function closeOnBackdropClick(event: MouseEvent<HTMLDialogElement>) {
        if (event.target === event.currentTarget)
            event.currentTarget.close();
    }

    return (
        <>
            <PaletteTrigger shortcut={shortcut} onOpen={openPalette} />
            <dialog
                ref={dialogRef}
                aria-label="Search"
                onClick={closeOnBackdropClick}
                onKeyDown={keepTabInside}
                className="mx-auto mt-[10vh] max-h-[80dvh] w-[min(52rem,calc(100vw-1.5rem))] overflow-hidden rounded-stage border-(length:--rule-width) border-control-edge bg-workspace p-0 text-ink shadow-slab transition-[opacity,scale,display,overlay] transition-discrete duration-150 ease-out backdrop:bg-on-field/45 starting:open:scale-97 starting:open:opacity-0 max-md:mt-3"
            >
                <div className="flex max-h-[80dvh] flex-col">
                    <div className="flex items-center gap-3 border-b border-edge px-4 max-sm:grid max-sm:grid-cols-[auto_minmax(0,1fr)_auto] max-sm:gap-y-0 max-sm:pb-3 has-[.palette-input:focus-visible]:shadow-[inset_0_-2px_0_var(--color-ink)]">
                        <Icon name="search" className="text-ink-2" />
                        <input
                            ref={inputRef}
                            type="text"
                            role="combobox"
                            enterKeyHint="search"
                            aria-label="Search and jump"
                            aria-expanded={options.length > 0}
                            aria-controls={listId}
                            aria-activedescendant={activeOption ? `${listId}-${activeOption.index}` : undefined}
                            autoComplete="off"
                            autoFocus
                            value={query}
                            onChange={(event) => {
                                setQuery(event.target.value);
                                setActiveIndex(0);
                            }}
                            onKeyDown={moveOrOpen}
                            placeholder="Views, categories, feeds"
                            className="palette-input h-16 min-w-0 flex-1 bg-transparent placeholder:text-muted max-sm:col-span-2"
                        />
                        {categories.length > 0 && (
                            <ScopeSelect id={scopeId} isShown={Boolean(trimmedQuery)} categories={categories} scopeHref={scopeHref} onChange={setScopeHref} />
                        )}
                        <Keycap className="text-meta max-sm:col-start-3 pointer-coarse:hidden">Esc</Keycap>
                        <button
                            type="button"
                            onClick={() => dialogRef.current?.close()}
                            className="min-h-11 text-ui font-semibold underline decoration-1 underline-offset-4 max-sm:col-start-3 pointer-fine:hidden"
                        >
                            Cancel
                        </button>
                    </div>
                    <div className="min-h-0 flex-1 overflow-y-auto py-2 md:min-h-80">
                        {options.length > 0 ? (
                            <ul id={listId} role="listbox" aria-label="Results">
                                {groups.map((group) => (
                                    <ResultList
                                        key={group.label}
                                        group={group}
                                        listId={listId}
                                        query={trimmedQuery}
                                        activeIndex={activePosition}
                                        onOpen={openResult}
                                        onActivate={setActiveIndex}
                                    />
                                ))}
                            </ul>
                        ) : (
                            <NoResults
                                query={trimmedQuery}
                                scopeHref={scopeHref}
                                canSearchArticles={Boolean(search)}
                                onSearchEverywhere={() => setScopeHref(null)}
                            />
                        )}
                    </div>
                    <PaletteFooter />
                </div>
            </dialog>
        </>
    );
}

// The platform never changes while the page is open.
function subscribeToNothing() {
    return () => {};
}

function isApplePlatform() {
    return /Mac|iPhone|iPad/.test(navigator.platform);
}

function PaletteTrigger({ shortcut, onOpen }: PaletteTriggerProps) {
    return (
        <button
            id="shell-search"
            type="button"
            aria-haspopup="dialog"
            aria-keyshortcuts="Meta+K Control+K"
            onClick={onOpen}
            className="search-trigger inline-flex min-h-11 min-w-11 flex-none items-center justify-center gap-2 rounded-control border-[1.5px] border-control-edge px-2.5 font-semibold text-ink-2 @max-sm:border-transparent transition-colors duration-150 hover:text-ink @max-sm:hover:bg-ink/5 lg:min-h-10 lg:min-w-10 @sm:w-full @sm:max-w-xl @sm:justify-start @sm:bg-ground @sm:px-3 @sm:hover:border-ink"
        >
            <Icon name="search" />
            <span className="truncate font-medium @max-sm:sr-only">Search and jump</span>
            <kbd className="ml-auto rounded-tag border border-edge bg-workspace px-1.5 font-sans text-meta font-semibold whitespace-nowrap text-ink-2 @max-sm:hidden [@media(hover:none)_and_(pointer:coarse)]:hidden">
                {shortcut}
            </kbd>
        </button>
    );
}

// Wider screens add it once there's a query; a phone keeps it, invisible and inert, beside Cancel on the second row.
function ScopeSelect({ id, isShown, categories, scopeHref, onChange }: ScopeSelectProps) {
    return (
        <span inert={!isShown} className={`flex flex-none items-center gap-2 max-sm:col-span-2 max-sm:max-[16em]:col-span-3 max-sm:max-[16em]:flex-wrap sm:max-w-[45%] ${isShown ? '' : 'invisible sm:hidden'}`}>
            <label htmlFor={id} className="text-meta font-semibold text-ink-2">
                in
            </label>
            {/* A native select (right on phones and for screen readers), drawn as Settings' Sort select. */}
            <span className="relative flex min-w-0 items-center max-sm:flex-1">
                <select
                    id={id}
                    aria-label="Search in"
                    value={scopeHref ?? ''}
                    onChange={(event) => onChange(event.target.value || null)}
                    className="h-9 w-full min-w-[min(8em,100%)] cursor-pointer appearance-none truncate rounded-toggle border-[1.5px] border-control-edge bg-control-fill pr-8 pl-2.5 text-field font-semibold text-ink hover:border-ink pointer-coarse:h-11"
                >
                    <option value="">All categories</option>
                    {categories.map((category) => (
                        <option key={category.href} value={category.href}>
                            {category.name}
                        </option>
                    ))}
                </select>
                <Icon name="expand" size="inline" className="pointer-events-none absolute right-2.5" />
            </span>
        </span>
    );
}

function Keycap({ className = '', children }: { className?: string; children: string }) {
    return <kbd className={`rounded-tag border border-edge px-1.5 font-sans font-semibold text-ink-2 ${className}`}>{children}</kbd>;
}

// The group's aria-label names it for screen readers; the visible label is for sighted readers.
function ResultList({ group, listId, query, activeIndex, onOpen, onActivate }: ResultListProps) {
    return (
        <li role="presentation">
            <p aria-hidden="true" className="px-4 pt-2 pb-1 text-meta font-semibold text-muted">
                {group.label}
            </p>
            <ul role="group" aria-label={group.label}>
                {group.options.map((option) => (
                    <li
                        key={`${group.label}-${'href' in option ? option.href : 'action'}-${option.title}`}
                        id={`${listId}-${option.index}`}
                        role="option"
                        aria-selected={option.index === activeIndex}
                        onClick={() => onOpen(option)}
                        onMouseMove={() => onActivate(option.index)}
                        className={`flex cursor-pointer items-center gap-3 px-4 py-2.5 ${option.index === activeIndex ? ACTIVE_RESULT : ''}`}
                    >
                        <ResultLead lead={option.lead} />
                        <span className="min-w-0 flex-1">
                            <span title={option.title} className="block truncate text-ui font-medium">
                                <HighlightedText text={option.title} query={query} />
                            </span>
                            {option.detail && <span className="block truncate text-meta text-muted">{option.detail}</span>}
                        </span>
                        {option.aside && <span className="flex-none text-meta text-muted">{option.aside}</span>}
                        {option.locked && <Icon name="locked" size="inline" className="flex-none text-ink-2" />}
                    </li>
                ))}
            </ul>
        </li>
    );
}

function ResultLead({ lead }: { lead: ResultOption['lead'] }) {
    const boxClasses = 'grid size-7 flex-none place-items-center rounded-tag';

    if ('icon' in lead) {
        return (
            <span aria-hidden="true" className={`${boxClasses} text-ink-2`}>
                <Icon name={lead.icon} />
            </span>
        );
    }

    // A feed: the tile its sidebar row leads with.
    if ('tile' in lead) {
        return (
            <span aria-hidden="true" className={boxClasses}>
                <FeedTile initial={lead.tile} color={lead.color} iconUrl={lead.iconUrl} size="md" />
            </span>
        );
    }

    if ('color' in lead) {
        return (
            <span aria-hidden="true" className={boxClasses}>
                <FieldDot color={lead.color} />
            </span>
        );
    }

    return (
        <span aria-hidden="true" className={`${boxClasses} bg-panel text-meta font-bold text-ink-2`}>
            {lead.initial}
        </span>
    );
}

function HighlightedText({ text, query }: { text: string; query: string }) {
    return matchParts(text, query).map((part, index) => {
        if (!part.isMatch)
            return part.text;

        return (
            <mark key={index} className="bg-field-lemon text-on-field">
                {part.text}
            </mark>
        );
    });
}

// Says what to type before a query, or why nothing matched, with a way to widen a scoped search.
function NoResults({ query, scopeHref, canSearchArticles, onSearchEverywhere }: NoResultsProps) {
    let title: string;
    let hint: string;

    if (!query) {
        title = 'Jump anywhere';
        hint = canSearchArticles
            ? 'Type a view, a category, an article or a feed.'
            : 'Type a view, a category or a feed.';
    } else {
        title = `Nothing matches “${query}”`;
        hint = scopeHref ? 'Try every category, or fewer letters.' : 'Try fewer letters, or another word.';
    }

    return (
        <div role="status" className="flex flex-col items-center gap-2 px-6 py-10 text-center">
            <Icon name={query ? 'no-results' : 'search'} size="nav" className="text-ink-2" />
            <p className="type-title">{title}</p>
            <p className="max-w-80 text-ui text-ink-2">{hint}</p>
            {query && scopeHref && (
                <button type="button" onClick={onSearchEverywhere} className="tool-button mt-2">
                    Search every category
                </button>
            )}
        </div>
    );
}

function PaletteFooter() {
    return (
        <p className="flex gap-4 border-t border-edge px-4 py-2.5 text-meta text-muted pointer-coarse:hidden">
            <span>
                <Keycap>↑</Keycap> <Keycap>↓</Keycap> move
            </span>
            <span>
                <Keycap>↵</Keycap> open
            </span>
            <span>
                <Keycap>Esc</Keycap> close
            </span>
        </p>
    );
}
