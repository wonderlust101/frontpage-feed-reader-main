'use client';

// Search, the shell's one global utility: Ctrl/Cmd + K or the toolbar button opens a native modal <dialog> that both
// searches and navigates. "Search in" sits in the query's row, or a phone's always-there second row: results never move.

import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';
import { useBackdropPress } from '@/lib/hooks/use-backdrop-press';
import { useIsApplePlatform } from '@/lib/hooks/use-is-apple-platform';
import { useSayCount } from '@/lib/hooks/use-say-count';
import type { ShellCategory, ShellView } from '../nav-entries';
import { NoResults, nothingWords } from './no-results';
import { ResultList } from './result-list';
import { buildResultGroups, type DiscoverSearch, type ResultOption, type SearchFn, type SearchSource, type ShellCommand } from './search-results';

// `bar` goes over the results (SearchLoadError); `lost` is what is missing, in words: "feeds".
export interface SearchNotice { bar: ReactNode; lost: string }

interface SearchPaletteProps {
    commands?: ShellCommand[];
    views: ShellView[];
    categories: ShellCategory[];
    sources?: SearchSource[];
    search?: SearchFn;
    // Discover's feeds and Add Feed from an address: a reader's only.
    discover?: DiscoverSearch;
    // What of the reader's own couldn't be searched, while there is a query.
    notice?: SearchNotice;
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

const COMPOSING_KEY_CODE = 229;

export function SearchPalette({ commands = [], views, categories, sources = [], search, discover, notice, currentCategoryHref, onJump }: SearchPaletteProps) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const router = useRouter();
    const listId = useId();
    const scopeId = useId();
    const isMac = useIsApplePlatform();
    const [query, setQuery] = useState('');
    const [scopeHref, setScopeHref] = useState<string | null>(null);
    const [activeIndex, setActiveIndex] = useState(0);
    const [saidCount, setSaidCount] = useState('');
    const { onPointerDown, isOnBackdrop } = useBackdropPress();

    const trimmedQuery = query.trim();
    const searchResults = search && trimmedQuery ? search(trimmedQuery, scopeHref) : null;
    const found = discover && trimmedQuery ? discover.find(trimmedQuery) : null;
    const groups = buildResultGroups({
        query,
        commands: found?.address ? [found.address, ...commands] : commands,
        views,
        categories,
        sources,
        // None of them is in one of the reader's categories.
        discover: scopeHref ? [] : found?.feeds,
        searchResults,
        scopeHref,
        currentCategoryHref,
    });
    const options = groups.flatMap((group) => group.options);

    // The list can shrink under a kept index (a new scope), so the active row is clamped to it.
    const activePosition = Math.min(activeIndex, options.length - 1);
    const activeOption = options[activePosition];
    const shortcut = isMac ? '⌘K' : 'Ctrl K';
    // Not before Discover's feeds have come: they may hold the match.
    const isWaiting = !scopeHref && Boolean(found?.isLoading);
    const nothing = { query: trimmedQuery, scopeHref, canSearchArticles: Boolean(search), notSearched: notice?.lost, hasDiscover: Boolean(discover) };

    function resultWords(): string {
        if (!trimmedQuery || (options.length === 0 && isWaiting))
            return '';

        if (options.length > 0)
            return `${options.length} ${options.length === 1 ? 'result' : 'results'}`;

        const { title, hint } = nothingWords(nothing);

        return `${title}. ${hint}`;
    }

    // The marked result keeps its id as the list under it changes, so a screen reader hears nothing by itself.
    useSayCount(`${trimmedQuery}|${scopeHref}|${isWaiting}|${notice?.lost}`, resultWords(), setSaidCount);

    // Selects the last query, so typing starts a new search.
    function openPalette() {
        dialogRef.current?.showModal();
        inputRef.current?.select();
    }

    useEffect(() => {
        function openOnShortcut(event: globalThis.KeyboardEvent) {
            if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
                event.preventDefault();

                // Not over a question or a sheet, which would still be there on the page it leads to. The menu is closed on the way (leave).
                if (!document.querySelector('dialog[open]:not([data-drawer])'))
                    openPalette();
            }
        }

        window.addEventListener('keydown', openOnShortcut);

        return () => window.removeEventListener('keydown', openOnShortcut);
    }, []);

    // Try Again worked: its row is gone with the focus it had, which goes back to the field.
    const hasNotice = Boolean(notice);

    useEffect(() => {
        if (!hasNotice && dialogRef.current?.open && (document.activeElement === null || document.activeElement === document.body))
            inputRef.current?.focus();
    }, [hasNotice]);

    // For another page: opened over the menu, it takes that along, or the page would load behind it.
    function leave() {
        dialogRef.current?.close();
        document.querySelector<HTMLDialogElement>('dialog[data-drawer][open]')?.close();
    }

    function openResult(option: ResultOption) {
        leave();

        if ('run' in option)
            option.run();
        else {
            router.push(option.href);
            onJump?.(option.href);
        }
    }

    // Arrow keys wrap at either end.
    function moveOrOpen(event: KeyboardEvent<HTMLInputElement>) {
        // Enter also accepts a word being composed (Japanese, Chinese); that one is not for the results. Safari sends it once the
        // word is done, with the key code of a composition.
        if (options.length === 0 || event.nativeEvent.isComposing || event.keyCode === COMPOSING_KEY_CODE)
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

        const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('input, select, button, a[href]')).filter(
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
        if (isOnBackdrop(event))
            event.currentTarget.close();
    }

    return (
        <>
            <PaletteTrigger shortcut={shortcut} onOpen={openPalette} />
            <dialog
                ref={dialogRef}
                data-search
                aria-label="Search"
                onPointerDown={onPointerDown}
                onClick={closeOnBackdropClick}
                onKeyDown={keepTabInside}
                className="mx-auto mt-[10vh] max-h-[80dvh] w-[min(52rem,calc(100vw-1.5rem))] overflow-hidden rounded-stage border-(length:--rule-width) border-control-edge bg-workspace p-0 text-ink shadow-slab transition-[opacity,scale,display,overlay] transition-discrete duration-150 ease-out backdrop:bg-on-field/45 starting:open:scale-97 starting:open:opacity-0 max-md:mt-3 max-sm:m-0 max-sm:h-dvh max-sm:max-h-none max-sm:w-screen max-sm:max-w-none max-sm:rounded-none max-sm:border-0 max-sm:shadow-none"
            >
                <span role="status" className="sr-only">{saidCount}</span>
                <div className="flex max-h-[80dvh] flex-col max-sm:h-full max-sm:max-h-none">
                    <div className="flex items-center gap-3 border-b border-edge px-4 max-sm:grid max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:gap-x-3.5 max-sm:gap-y-0.5 max-sm:pt-2 max-sm:pb-1 sm:has-[.palette-input:focus-visible]:shadow-[inset_0_-2px_0_var(--color-ink)]">
                        {/* A phone's field is a box of its own; wider, the row is the field. */}
                        <span className="flex min-w-0 items-center gap-2 rounded-control border-2 border-control-edge bg-control-fill px-3 has-[.palette-input:focus-visible]:border-ink max-sm:col-start-1 max-sm:row-start-1 sm:contents">
                            <Icon name="search" className="text-ink-2" />
                            <input
                                ref={inputRef}
                                type="text"
                                role="combobox"
                                enterKeyHint="search"
                                aria-label="Search and Jump"
                                aria-expanded={options.length > 0}
                                aria-controls={listId}
                                aria-activedescendant={activeOption ? `${listId}-${activeOption.index}` : undefined}
                                autoComplete="off"
                                autoFocus
                                value={query}
                                onChange={(event) => {
                                    setQuery(event.target.value);
                                    setActiveIndex(0);
                                    // Emptied, so the same count is news again.
                                    setSaidCount('');

                                    if (event.target.value.trim())
                                        discover?.want();
                                }}
                                onKeyDown={moveOrOpen}
                                placeholder={discover ? 'Views, categories, feeds, topics' : 'Views, categories, feeds'}
                                className="palette-input h-16 min-w-0 flex-1 bg-transparent placeholder:text-muted max-sm:h-10"
                            />
                        </span>
                        {categories.length > 0 && (
                            <ScopeSelect id={scopeId} isShown={Boolean(trimmedQuery)} categories={categories} scopeHref={scopeHref} onChange={setScopeHref} />
                        )}
                        <button
                            type="button"
                            onClick={() => dialogRef.current?.close()}
                            className="min-h-11 text-ui font-semibold underline decoration-1 underline-offset-4 max-sm:col-start-2 max-sm:row-start-1 sm:pointer-fine:hidden"
                        >
                            Cancel
                        </button>
                    </div>
                    <div className="min-h-0 flex-1 overflow-y-auto py-2 md:min-h-[min(20rem,calc(80dvh-7rem))]">
                        {trimmedQuery && notice?.bar}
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
                            !isWaiting && (
                                <NoResults {...nothing} onSearchEverywhere={() => setScopeHref(null)} onBrowseDiscover={leave} />
                            )
                        )}
                    </div>
                    <PaletteFooter />
                </div>
            </dialog>
        </>
    );
}

function PaletteTrigger({ shortcut, onOpen }: PaletteTriggerProps) {
    return (
        <button
            id="shell-search"
            type="button"
            data-tour="search"
            aria-haspopup="dialog"
            aria-keyshortcuts="Meta+K Control+K"
            onClick={onOpen}
            className="search-trigger inline-flex min-h-11 min-w-11 flex-none items-center justify-center gap-2 rounded-control border-[1.5px] border-control-edge px-2.5 font-semibold text-ink-2 @max-sm:ml-auto @max-sm:border-transparent transition-colors duration-150 hover:text-ink @max-sm:hover:bg-ink/5 lg:min-h-10 lg:min-w-10 @sm:w-full @sm:max-w-xl @sm:justify-start @sm:bg-ground @sm:px-3 @sm:hover:border-ink"
        >
            <Icon name="search" size="text" />
            <span className="truncate font-medium @max-sm:sr-only">Search and Jump</span>
            <kbd className="ml-auto rounded-tag border border-edge bg-workspace px-1.5 font-sans text-meta font-semibold whitespace-nowrap text-ink-2 @max-sm:hidden [@media(hover:none)_and_(pointer:coarse)]:hidden">
                {shortcut}
            </kbd>
        </button>
    );
}

// Shown once there's a query; until then it keeps its place, invisible and inert, so the field beside it never moves
// (on a phone, the second row).
function ScopeSelect({ id, isShown, categories, scopeHref, onChange }: ScopeSelectProps) {
    return (
        <span inert={!isShown} className={`flex flex-none items-center gap-2 max-sm:col-span-2 max-sm:row-start-2 max-sm:max-w-full max-sm:justify-self-start sm:max-w-[45%] ${isShown ? '' : 'invisible'}`}>
            <label htmlFor={id} className="text-meta font-semibold whitespace-nowrap text-ink-2">
                <span className="sm:hidden">Search </span>in
            </label>
            {/* A native select (right on phones and for screen readers), drawn as Settings' Sort select. */}
            <span className="relative flex min-w-0 items-center">
                <select
                    id={id}
                    aria-label="Search in"
                    value={scopeHref ?? ''}
                    onChange={(event) => onChange(event.target.value || null)}
                    className="h-9 w-full min-w-[min(8em,100%)] cursor-pointer appearance-none truncate rounded-toggle border-[1.5px] border-control-edge bg-control-fill pr-8 pl-2.5 text-field font-semibold text-ink hover:border-ink max-sm:h-11 max-sm:field-sizing-content max-sm:w-auto max-sm:max-w-full max-sm:border-0 max-sm:bg-transparent max-sm:pl-0 max-sm:underline max-sm:decoration-1 max-sm:underline-offset-4 pointer-coarse:h-11"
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
