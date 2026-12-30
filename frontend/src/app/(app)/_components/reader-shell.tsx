'use client';

// The signed-in shell: it unwraps the reader's lists streamed from the layout and owns the sidebar's edits (create,
// rename, recolor, pin, arrange, delete with Undo); docs/interface.md, "The sidebar", describes each.

import { UNCATEGORIZED, type CategoryColor, type PageLayout } from '@frontpage/shared';
import { useQueryClient } from '@tanstack/react-query';
import { usePathname, useRouter } from 'next/navigation';
import { startTransition, use, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { AppShell } from '@/components/app-shell/app-shell';
import { FailedMenuRows } from '@/components/feedback/failed-rows';
import { FeedbackProvider, useFeedbackActions } from '@/components/feedback/feedback-store';
import { ArrangeKitContext } from '@/components/app-shell/arrange/arrange-kit';
import type { RailPlace } from '@/components/app-shell/nav-entries';
import { NavRow } from '@/components/app-shell/nav-row';
import { DRAG_KIT } from '@/components/app-shell/arrange/drag-kit';
import { ShellCategoryList, type RowExpansion, type RowRename } from '@/components/app-shell/category-list/category-list';
import { ShellToastHost } from '@/components/app-shell/shell-toast';
import { SettingsNav } from '@/components/app-shell/sidebar/settings-nav';
import { Icon } from '@/components/ui/icon';
import { CategoriesEmpty } from '@/features/categories/components/categories-empty';
import { CategoryRowsSkeleton } from '@/features/categories/components/category-rows-skeleton';
import { CreateCategoryForm, NewCategoryButton } from '@/features/categories/components/new-category';
import { leastUsedField } from '@/features/categories/reader-categories';
import { sidebarSortCookie, type SidebarSort } from '@/features/categories/sidebar-sort';
import { readerDayOptions, type DayOptions } from '@/features/items/day-groups';
import { dayOptionsCookie } from '@/features/items/day-options';
import type { ItemScope } from '@/features/items/items-query';
import { SortMenu } from '@/features/categories/components/sort-menu';
import { CHANGE_EMAIL_HREF, CHANGE_PASSWORD_HREF, DELETE_ACCOUNT_HREF, DISCOVER_PAGE, isDiscoverPath, isSettingsPath, READER_HOME, readerCategoryHref, SETTINGS_HOME, WELCOME_PAGE } from '@/lib/routes';
import { addFeedCommand, AddFeedButton, AddFeedContext, AddFeedDialog, type AddFeedOptions, type OpenAddFeed } from './add-feed';
import type { AddedFeed } from './add-feed-dialog';
import { ArrangeTip } from './arrange-tip';
import { FrontPageNews } from './front-page-news';
import { ReaderProviders } from './reader-providers';
import { ReaderSession, type ReaderLists } from './reader-session';
import { ShellFeedback } from './shell-feedback';
import { CategoriesLoadError, FeedsLoadError, notSearched } from './shell-load-errors';
import { SidebarDialogs } from './sidebar-dialogs';
import { markArrangeTipSeen } from '../_lib/arrange-tip';
import { focusPageHeading } from '../_lib/focus-page-heading';
import { categoryRowKeys, focusCategoryRow, focusFeedRows } from '../_lib/focus-category-row';
import { layoutCommands } from '../_lib/layout-commands';
import { replaceFeed, type FeedReplace } from '../_lib/replace-feed';
import { backTarget, SettingsBackContext } from '../_lib/settings-back';
import { SETTINGS_PLACES, SETTINGS_RAIL } from '../_lib/settings-places';
import { SETTINGS_SECTIONS, settingsSectionAt } from '../_lib/settings-sections';
import { READER_SECTIONS } from '../_lib/shell-sections';
import { feedSearchSources, markSaved, openedCategory, shellRows, sidebarLookups } from '../_lib/sidebar-rows';
import { useArrangeTip } from '../_hooks/use-arrange-tip';
import { useDiscoverSearch } from '../_hooks/use-discover-search';
import { useKeepsUncategorized } from '../_hooks/use-keeps-uncategorized';
import { useOpenFresh } from '../_hooks/use-open-fresh';
import { usePageLayout } from '../_hooks/use-page-layout';
import { useReaderLibrary } from '../_hooks/use-reader-library';
import { LibrarySourceContext } from '../_lib/library-source';
import { READER_SOURCE } from '../_lib/reader-source';
import { StartLayoutContext } from '../_lib/resolve-layout';
import { useSidebarRename } from '../_hooks/use-sidebar-rename';
import { useShownReader } from '../_hooks/use-shown-reader';
import { useSidebarRowActions } from '../_hooks/use-sidebar-row-actions';
import { usePathScope } from '../_hooks/use-reader-list';
import { ReaderNavStoreProvider, useReaderNav } from '../_lib/reader-nav-store';
import { ServerDaysContext } from '../_lib/server-clock';
import { SidebarStoreProvider, useSidebar, useSidebarStore } from '../_lib/sidebar-store';

interface ReaderShellLists extends ReaderLists {
    sidebarSort: SidebarSort;
    readerKey: string;
    readerName: string | null;
    verifyFor: string | null;
    startLayout: PageLayout;
    days: DayOptions | null;
}

interface ReaderShellProps {
    lists: Promise<ReaderShellLists>;
    account: ReactNode;
    children: ReactNode;
}

// With what was followed on Discover, on the front page's tab.
const SECTIONS = READER_SECTIONS.map((section) => (section.href === READER_HOME ? { ...section, sticker: <FrontPageNews /> } : section));

// `key`: a new one on each open, so the dialog starts afresh.
interface AddFeedOpen extends AddFeedOptions {
    key: number;
}

export function ReaderShell({ lists, account, children }: ReaderShellProps) {
    const initial = use(lists);
    const pathname = usePathname();
    // Drawn open by the server too, so a feed's page never shows its category folded first.
    const openCategory = openedCategory(pathname, initial.subscriptions?.subscriptions ?? []);

    return (
        <ReaderSession key={initial.readerKey} lists={initial}>
            <LibrarySourceContext value={READER_SOURCE}>
                <ServerDaysContext value={initial.days}>
                    <StartLayoutContext value={initial.startLayout}>
                        <FeedbackProvider>
                            <SidebarStoreProvider init={{ sort: initial.sidebarSort, pathname, openCategory }}>
                                <ReaderNavStoreProvider>
                                    <ShellToastHost>
                                        <ReaderShellContent
                                            account={account}
                                            readerKey={initial.readerKey}
                                            readerName={initial.readerName}
                                            verifyFor={initial.verifyFor}
                                        >
                                            {children}
                                        </ReaderShellContent>
                                    </ShellToastHost>
                                </ReaderNavStoreProvider>
                            </SidebarStoreProvider>
                        </FeedbackProvider>
                    </StartLayoutContext>
                </ServerDaysContext>
            </LibrarySourceContext>
        </ReaderSession>
    );
}

type ShellContentProps = Pick<ReaderShellLists, 'readerKey' | 'readerName' | 'verifyFor'> & Pick<ReaderShellProps, 'account' | 'children'>;

function ReaderShellContent({ account, readerKey, readerName, verifyFor, children }: ShellContentProps) {
    useShownReader(readerKey, readerName);

    const sidebar = useSidebarStore();
    const client = useQueryClient();
    // Made once for every screen in the shell. The sidebar's actions put focus on its own rows; Settings binds its own.
    const { library, shared } = useReaderLibrary({
        categories: (ids) => focusCategoryRow(...ids.flatMap(categoryRowKeys), READER_HOME),
        feeds: (feeds) => focusFeedRows(feeds, sidebar.getState().expanded),
        home: () => focusCategoryRow(READER_HOME),
    }, readerKey);
    const store = library.categories;
    const feedback = useFeedbackActions();
    const pathname = usePathname();
    const router = useRouter();
    const isSettings = isSettingsPath(pathname);
    // The reader page open before Settings, for Settings' way back; a Settings page loaded first starts at All Items.
    const [readerPath, setReaderPath] = useState(() => (isSettings ? READER_HOME : pathname));
    const [readerScope, setReaderScope] = useState<ItemScope | null>(null);
    const { state } = store;
    const { actions } = sidebar.getState();
    const { sort, isCreating, createDraft, expanded, saved } = useSidebar(
        useShallow((state) => ({
            sort: state.sort,
            isCreating: state.isCreating,
            createDraft: state.createDraft,
            expanded: state.expanded,
            saved: state.saved,
        })),
    );
    // The touch tip on moving a row, until the first move (or its close).
    const isTipDue = useArrangeTip();
    // The add-feed dialog, while open: a new key each time, so it opens fresh.
    const [addFeed, setAddFeed] = useState<AddFeedOpen | null>(null);
    const openAddFeed: OpenAddFeed = (options) => setAddFeed((open) => ({ key: (open?.key ?? 0) + 1, ...options }));
    const discover = useDiscoverSearch(openAddFeed, library.subscriptions.state.subscriptions.map((feed) => feed.feedId));
    // Ctrl K sets the layout of the list on screen, or of the list an open article is in.
    const listScope = usePathScope(pathname);
    const { pageName: listName, ...listLayout } = usePageLayout(listScope ?? { kind: 'all' });
    const showNews = useReaderNav((state) => state.showNews);
    const commands = [
        ...(showNews ? [showNews] : []),
        addFeedCommand(openAddFeed),
        ...(listScope && listName ? layoutCommands(listScope, listName, listLayout, library.setPageLayout) : []),
    ];

    // A view of the whole list: drawn as a transition, in slices the browser can answer input between, so a long list
    // (a category of hundreds unfolded) never holds the page in one long task; the menu closes at once.
    function changeSort(next: SidebarSort) {
        startTransition(() => actions.setSort(next));
        rememberSort(next);
    }

    // `id` is the row's rowId; `message` is read out. A dropped feed's row offers `undo` in place of a toast.
    function showOnRow(id: string, word: string, message: string, filed?: { id: string; categoryId: string | null }, undo?: () => void) {
        actions.showOnRow({ id, word, filed, undo });

        if (message)
            feedback.announce(message);
    }

    // Feeds added in the dialog: their categories open and their rows say so for a moment (the dialog announced each). A
    // broken feed replaced goes now, so its toast's Undo is in reach outside the dialog.
    function showAdded(added: AddedFeed[], replace?: FeedReplace) {
        const [first, ...others] = added.map((feed) => feed.feedId);

        setAddFeed(null);
        // The dialog gave focus back to the button that opened it; when that button has gone (an empty category's Add feed,
        // once the category has articles), focus goes to the page's heading rather than nowhere.
        requestAnimationFrame(() => {
            if (document.activeElement === document.body)
                document.querySelector<HTMLElement>('main h1[tabindex="-1"]')?.focus();
        });

        if (replace)
            void replaceFeed(replace, library.subscriptions, (href) => router.replace(href));

        if (!first)
            return;

        for (const { categoryId } of added)
            actions.expand(categoryId ?? UNCATEGORIZED);

        actions.showOnRow({ id: first, word: 'Added', others });
    }

    // The email and password forms and the Delete account row take the focus themselves.
    function afterJump(href: string) {
        openFresh(href);

        // Discover puts the focus on the card's Follow itself.
        if (href !== CHANGE_EMAIL_HREF && href !== CHANGE_PASSWORD_HREF && href !== DELETE_ACCOUNT_HREF && !href.startsWith(`${DISCOVER_PAGE}?`))
            focusPageHeading({ href, unlessAsked: true });
    }

    // `focusAt`: the rows to focus, the first one on screen (by its key where its href shows twice: a pinned feed's copy).
    function showSaved(id: string, message: string, ...focusAt: string[]) {
        showOnRow(id, 'Saved', message);
        focusCategoryRow(...focusAt);
    }

    if (!isSettings && pathname !== readerPath)
        setReaderPath(pathname);

    // That page's list by id, so Back still finds it after a rename in Settings changes its slug.
    if (!isSettings && listScope && listScope !== readerScope && JSON.stringify(listScope) !== JSON.stringify(readerScope))
        setReaderScope(listScope);

    const keepsUncategorized = useKeepsUncategorized(state.uncategorized !== null, pathname === readerCategoryHref(UNCATEGORIZED));
    const feeds = library.subscriptions.state.subscriptions;
    const { openFresh, onLinkClick } = useOpenFresh({ categories: state.categories, feeds });
    const articleTitle = (scope: ItemScope, shortId: string) => client.getQueryData(READER_SOURCE.item(scope, shortId).queryKey)?.item.title;
    const back = backTarget(readerPath, { categories: state.categories, feeds, articleTitle }, readerScope);
    const backPlace: RailPlace = { href: back.href, name: `Back to ${back.label}`, color: 'var(--color-field-lemon)', icon: 'back' };
    const settingsRail = { label: 'Settings pages', back: backPlace, places: SETTINGS_RAIL, current: settingsSectionAt(pathname)?.href ?? pathname };
    const filed = saved?.filed;
    const shownSaved = !filed || feeds.some((feed) => feed.id === filed.id && feed.categoryId === filed.categoryId) ? saved : null;
    const lookups = sidebarLookups(state.categories, feeds);
    const { renameForm, startRename, editingKey } = useSidebarRename({ library, lookups, showSaved });
    const rows = shellRows({ state, feeds, pinEntries: library.pinEntries, sort, keepsUncategorized });
    const shellCategories = markSaved(rows.categories, shownSaved, actions.takeBackSaved);
    const shellPinned = markSaved(rows.pinned, shownSaved, actions.takeBackSaved);
    const { rowMenu, arrange } = useSidebarRowActions({ library, rows, lookups, sort, isTipDue, changeSort, showOnRow, startRename });
    // Each its own value, so unfolding a category doesn't make the rename (and every row's F2) new.
    const rename: RowRename = {
        editingKey,
        editor: renameForm,
        onStart: (row, group) => {
            if (lookups.category(row) || lookups.feed(row))
                startRename(row, group);
        },
    };
    const expansion: RowExpansion = { expanded, onToggle: actions.toggleExpanded };

    // On a feed's page, its category opens (once per page, so the reader can still fold it), unless the feed is pinned:
    // its pin is already in view, and is the row marked as the page. Before paint, so the row never shows folded first.
    useLayoutEffect(() => {
        actions.openPage(pathname, openedCategory(pathname, feeds));
    }, [actions, pathname, feeds]);

    useEffect(() => actions.dispose, [actions]);

    // The server draws the next page's list in this zone.
    useEffect(() => {
        document.cookie = dayOptionsCookie(readerDayOptions());
    }, []);

    // A new page with focus nowhere (the link used went with its rows, as Settings swaps them, or with its menu) gets it on
    // its heading, unless the page takes it first (a list gives it back to the row that was opened).
    const shownPath = useRef(pathname);

    useEffect(() => {
        if (shownPath.current !== pathname)
            focusPageHeading({ href: pathname, onlyIfLost: true });

        shownPath.current = pathname;
    }, [pathname]);

    async function create(name: string, color: CategoryColor | null) {
        const result = await store.create(name, color);

        if ('href' in result) {
            actions.endCreate();
            showSaved(result.id, `Created ${name}.`, result.href);
        }

        return result;
    }

    function cancelCreate() {
        actions.endCreate();
        // Back to "+ New", in the panel or the drawer, whichever is on screen.
        requestAnimationFrame(() =>
            Array.from(document.querySelectorAll<HTMLElement>('[data-new-category]'))
                .find((button) => button.checkVisibility())
                ?.focus(),
        );
    }

    function newCategoryButton(variant: 'icon' | 'labelled') {
        return <NewCategoryButton variant={variant} expanded={isCreating} onClick={() => (isCreating ? cancelCreate() : actions.startCreate())} />;
    }

    function panelNotice() {
        if (state.status === 'loading')
            return <CategoryRowsSkeleton />;

        if (state.status === 'error')
            return <CategoriesLoadError library={library} />;

        if (state.categories.length > 0)
            return undefined;

        // With Uncategorized showing, the Categories label is there too, and its "+" is the one New category.
        return <CategoriesEmpty action={rows.categories.length > 0 ? undefined : newCategoryButton('labelled')} />;
    }

    // The categories are there, their feeds aren't.
    const isFeedsAlone = state.status === 'ready' && library.subscriptions.state.status === 'error';
    const suggestedField = leastUsedField(state.categories.map((category) => category.color));

    const form = (
        <>
            {isCreating && (
                <CreateCategoryForm
                    isRow
                    suggestedField={suggestedField}
                    draft={createDraft}
                    onDraftChange={actions.setCreateDraft}
                    onCreate={create}
                    onCancel={cancelCreate}
                />
            )}
        </>
    );

    // The welcome stands alone: it has its own header, <main> and messages.
    if (pathname === WELCOME_PAGE)
        return <ReaderProviders library={library} shared={shared} verifyFor={verifyFor}>{children}</ReaderProviders>;

    return (
        <ReaderProviders library={library} shared={shared} verifyFor={verifyFor}>
            <ArrangeKitContext value={DRAG_KIT}>
                <AddFeedContext value={openAddFeed}>
                    <SettingsBackContext value={back}>
                        {/* No control of its own: it hears its links' clicks, Enter's included. */}
                        <div className="contents" onClick={onLinkClick}>
                            <AppShell
                                homeHref={READER_HOME}
                                sections={SECTIONS}
                                placeSidebar={(sidebar) => !isDiscoverPath(pathname) && sidebar}
                                contentId={pathname === DISCOVER_PAGE ? 'discover-content' : undefined}
                                categories={shellCategories}
                                pinned={shellPinned}
                                account={account}
                                headerEnd={<HeaderAccount account={account} />}
                                sidebarAction={isSettings ? undefined : SIDEBAR_ADD_FEED}
                                nav={
                                    isSettings ? (
                                        <SettingsNav back={back} homeHref={SETTINGS_HOME} pages={SETTINGS_SECTIONS} />
                                    ) : (
                                        <>
                                            {DRAWER_ADD_FEED}
                                            <ShellCategoryList
                                                heading="Reading"
                                                isHeadingHidden
                                                rowMenu={rowMenu}
                                                action={newCategoryButton('icon')}
                                                form={form}
                                                notice={panelNotice()}
                                                alert={isFeedsAlone && <FeedsLoadError library={library} />}
                                                missingFeeds={isFeedsAlone && <FailedMenuRows count={2} className="pr-3 pl-11.5" />}
                                                rename={rename}
                                                homeCount={state.unreadTotal}
                                                expansion={expansion}
                                                sort={<SortMenu sort={sort} onChange={changeSort} />}
                                                labelNote={isTipDue && <ArrangeTip onClose={markArrangeTipSeen} />}
                                                arrange={arrange}
                                            />
                                        </>
                                    )
                                }
                                foot={
                                    isSettings ? undefined : (
                                        <NavRow href={SETTINGS_HOME} label="Settings" lead={<Icon name="manage" />} color="var(--color-field-lemon)" isCurrent={false} />
                                    )
                                }
                                rail={isSettings ? settingsRail : undefined}
                                places={SETTINGS_PLACES}
                                sources={feedSearchSources(feeds, state.categories)}
                                searchNotice={notSearched(library)}
                                commands={commands}
                                discover={discover}
                                onJump={afterJump}
                                feedback={<ShellFeedback />}
                            >
                                {children}
                            </AppShell>
                        </div>
                    </SettingsBackContext>
                    {addFeed && (
                        <AddFeedDialog
                            key={addFeed.key}
                            library={library}
                            categoryId={addFeed.categoryId}
                            startAddress={addFeed.address}
                            replaces={addFeed.replaces}
                            onClosed={showAdded}
                        />
                    )}
                </AddFeedContext>
                <SidebarDialogs library={library} rows={rows} />
            </ArrangeKitContext>
        </ReaderProviders>
    );
}

// The account at the header's end from lg up; below lg it is in the drawer.
function HeaderAccount({ account }: { account: ReactNode }) {
    return <div className="flex items-center max-lg:hidden">{account}</div>;
}

// Beside the sidebar's toggle (lg up), after the toggle, so nothing the fallback drew moves when it arrives.
const SIDEBAR_ADD_FEED = <AddFeedButton className="flex-1 justify-center" />;

// At the top of the drawer, under its logo; the sidebar (lg up) has its own beside the toggle.
const DRAWER_ADD_FEED = <AddFeedButton className="w-full justify-center lg:hidden" />;

// Kept in a cookie, so the server draws the sidebar in the same order.
function rememberSort(sort: SidebarSort) {
    document.cookie = sidebarSortCookie(sort);
}
