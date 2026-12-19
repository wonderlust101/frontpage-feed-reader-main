'use client';

// The signed-in shell: it unwraps the reader's lists streamed from the layout and owns the sidebar's edits (create,
// rename, recolor, pin, arrange, delete with Undo); the README's "The sidebar" section describes each.

import { UNCATEGORIZED, type CategoryColor } from '@frontpage/shared';
import { useQueryClient } from '@tanstack/react-query';
import { usePathname, useRouter } from 'next/navigation';
import { startTransition, Suspense, use, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { AppShell, ShellFrame } from '@/components/app-shell/app-shell';
import { announcementText, FeedbackProvider, useFeedback, useFeedbackActions } from '@/components/feedback/feedback-store';
import { ArrangeKitContext } from '@/components/app-shell/arrange/arrange-kit';
import { type RailPlace, type ShellView } from '@/components/app-shell/nav-entries';
import { NavRow } from '@/components/app-shell/nav-row';
import { DRAG_KIT } from '@/components/app-shell/arrange/drag-kit';
import { ShellCategoryList, type RowExpansion, type RowRename } from '@/components/app-shell/category-list/category-list';
import { ShellToast } from '@/components/app-shell/shell-toast';
import { SettingsNav } from '@/components/app-shell/sidebar/settings-nav';
import { Icon } from '@/components/ui/icon';
import { Toast } from '@/components/feedback/toast';
import { CategoriesEmpty } from '@/features/categories/components/categories-empty';
import { CategoryLoadError } from '@/features/categories/components/category-load-error';
import { CategoryRowsSkeleton } from '@/features/categories/components/category-rows-skeleton';
import { CreateCategoryForm, NewCategoryButton } from '@/features/categories/components/new-category';
import { leastUsedField } from '@/features/categories/reader-categories';
import { sidebarSortCookie, type SidebarSort } from '@/features/categories/sidebar-sort';
import type { ItemScope } from '@/features/items/items-query';
import { SortMenu } from '@/features/categories/components/sort-menu';
import { isSettingsPath, READER_HOME, readerCategoryHref, readerFeedHref, SETTINGS_HOME } from '@/lib/routes';
import { addFeedCommand, AddFeedButton, AddFeedContext, AddFeedDialog, type AddFeedOptions, type OpenAddFeed } from './add-feed';
import type { AddedFeed } from './add-feed-dialog';
import { ArrangeTip } from './arrange-tip';
import { ReaderSession, type ReaderLists } from './reader-session';
import { SidebarDialogs } from './sidebar-dialogs';
import { isArrangeTipDue, markArrangeTipSeen, subscribeArrangeTip } from '../_lib/arrange-tip';
import { focusPageHeading } from '../_lib/focus-page-heading';
import { focusCategoryRow, focusFeedRows } from '../_lib/focus-category-row';
import { layoutCommands } from '../_lib/layout-commands';
import { scopeFromPath } from '../_lib/page-scope';
import { replaceFeed, type FeedReplace } from '../_lib/replace-feed';
import { backTarget, SettingsBackContext } from '../_lib/settings-back';
import { SETTINGS_PLACES, SETTINGS_RAIL } from '../_lib/settings-places';
import { SETTINGS_SECTIONS, settingsSectionAt } from '../_lib/settings-sections';
import { feedSearchSources, markSaved, openedCategory, shellRows, sidebarLookups } from '../_lib/sidebar-rows';
import { useKeepsUncategorized } from '../_hooks/use-keeps-uncategorized';
import { usePageLayout } from '../_hooks/use-page-layout';
import { useReaderLibrary } from '../_hooks/use-reader-library';
import { LibrarySourceContext } from '../_lib/library-source';
import { READER_SOURCE } from '../_lib/reader-source';
import { LayoutActionsContext, ReadActionsContext, SharedLibraryContext, type LayoutActions, type ReadActions } from '../_lib/shared-library';
import { useSidebarRename } from '../_hooks/use-sidebar-rename';
import { useSidebarRowActions } from '../_hooks/use-sidebar-row-actions';
import { ReaderNavStoreProvider } from '../_lib/reader-nav-store';
import { SidebarStoreProvider, useSidebar, useSidebarStore } from '../_lib/sidebar-store';

interface ReaderShellLists extends ReaderLists {
    sidebarSort: SidebarSort;
    readerKey: string;
}

interface ReaderShellProps {
    lists: Promise<ReaderShellLists>;
    account: ReactNode;
    children: ReactNode;
}

// `key`: a new one on each open, so the dialog starts afresh.
interface AddFeedOpen extends AddFeedOptions {
    key: number;
}

// Kept here rather than in the layout: a server file can't read values exported from a client file.
const READER_SECTIONS = [{ href: READER_HOME, label: 'Feed', icon: 'all-items' }] satisfies ShellView[];

export function ReaderShell({ lists, account, children }: ReaderShellProps) {
    const initial = use(lists);
    const pathname = usePathname();
    // Drawn open by the server too, so a feed's page never shows its category folded first.
    const openCategory = openedCategory(pathname, initial.subscriptions?.subscriptions ?? []);

    return (
        <ReaderSession key={initial.readerKey} lists={initial}>
            <LibrarySourceContext value={READER_SOURCE}>
                <FeedbackProvider>
                    <SidebarStoreProvider init={{ sort: initial.sidebarSort, pathname, openCategory }}>
                        <ReaderNavStoreProvider>
                            <ReaderShellContent account={account} readerKey={initial.readerKey}>
                                {children}
                            </ReaderShellContent>
                        </ReaderNavStoreProvider>
                    </SidebarStoreProvider>
                </FeedbackProvider>
            </LibrarySourceContext>
        </ReaderSession>
    );
}

function ReaderShellContent({ account, readerKey, children }: { account: ReactNode; readerKey: string; children: ReactNode }) {
    const sidebar = useSidebarStore();
    const client = useQueryClient();
    // Made once for every screen in the shell. The sidebar's actions put focus on its own rows; Settings binds its own.
    const { library, shared } = useReaderLibrary({
        categories: (ids) => focusCategoryRow(...ids.map((id) => readerCategoryHref(id)), READER_HOME),
        feeds: (feeds) => focusFeedRows(feeds, sidebar.getState().expanded),
        home: () => focusCategoryRow(READER_HOME),
    }, readerKey);
    // Made once and calling the latest library when used, so the rows reading them (memo, measured) never redraw for it.
    // Every argument passes through: a dropped one (mark all's `refocus`) fails silently, as a shorter function still types.
    const latestLibrary = useRef(library);
    const [readActions] = useState<ReadActions>(() => ({
        setRead: (...args) => latestLibrary.current.setRead(...args),
        markAllRead: (...args) => latestLibrary.current.markAllRead(...args),
    }));

    useLayoutEffect(() => {
        latestLibrary.current = library;
    });

    const layoutActions: LayoutActions = { setPageLayout: library.setPageLayout };

    const store = library.categories;
    const feedback = useFeedbackActions();
    const toast = useFeedback((state) => state.queue.shown);
    const announcement = useFeedback(announcementText);
    const pathname = usePathname();
    const router = useRouter();
    const isSettings = isSettingsPath(pathname);
    // The reader page open before Settings, for Settings' way back; a Settings page loaded first starts at All items.
    const [readerPath, setReaderPath] = useState(() => (isSettings ? READER_HOME : pathname));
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
    // The touch tip on moving a row, until the first move (or its close); never drawn by the server.
    const isTipDue = useSyncExternalStore(subscribeArrangeTip, isArrangeTipDue, () => false);
    // The add-feed dialog, while open: a new key each time, so it opens fresh.
    const [addFeed, setAddFeed] = useState<AddFeedOpen | null>(null);
    const openAddFeed: OpenAddFeed = (options) => setAddFeed((open) => ({ key: (open?.key ?? 0) + 1, ...options }));
    // Ctrl K sets the layout of the list on screen, or of the list an open article is in.
    const listScope = scopeFromPath(pathname);
    const { pageName: listName, ...listLayout } = usePageLayout(listScope ?? { kind: 'all' });
    const commands = [addFeedCommand(openAddFeed), ...(listScope && listName ? layoutCommands(listScope, listName, listLayout, library.setPageLayout) : [])];

    // A view of the whole list: drawn as a transition, in slices the browser can answer input between, so a long list
    // (a category of hundreds unfolded) never holds the page in one long task; the menu closes at once.
    function changeSort(next: SidebarSort) {
        startTransition(() => actions.setSort(next));
        rememberSort(next);
    }

    // `message` is read out. A dropped feed's row offers `undo` in place of a toast.
    function showOnRow(href: string, word: string, message: string, filed?: { id: string; categoryId: string | null }, undo?: () => void) {
        actions.showOnRow({ href, word, filed, undo });

        if (message)
            feedback.announce(message);
    }

    // Feeds added in the dialog: their categories open and their rows say so for a moment (the dialog announced each). A
    // broken feed replaced goes now, so its toast's Undo is in reach outside the dialog.
    function showAdded(added: AddedFeed[], replace?: FeedReplace) {
        const [first, ...others] = added.map((feed) => readerFeedHref(feed.feedId));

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
            actions.expand(readerCategoryHref(categoryId ?? UNCATEGORIZED));

        actions.showOnRow({ href: first, word: 'Added', others });
    }

    // `focusAt`: the row to focus, by its key where its href shows twice (a pinned feed's copy).
    function showSaved(href: string, message: string, focusAt = href) {
        showOnRow(href, 'Saved', message);
        focusCategoryRow(focusAt, href);
    }

    if (!isSettings && pathname !== readerPath)
        setReaderPath(pathname);

    const keepsUncategorized = useKeepsUncategorized(state.uncategorized !== null, pathname === readerCategoryHref(UNCATEGORIZED));
    const feeds = library.subscriptions.state.subscriptions;
    const articleTitle = (scope: ItemScope, itemId: string) => client.getQueryData(READER_SOURCE.item(scope, itemId).queryKey)?.item.title;
    const back = backTarget(readerPath, { categories: state.categories, feeds, articleTitle });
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
            showSaved(result.href, `Created ${name}.`);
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
            return <CategoryLoadError onRetry={store.reload} />;

        if (state.categories.length > 0)
            return undefined;

        // With Uncategorized showing, the Categories label is there too, and its "+" is the one New category.
        return <CategoriesEmpty action={rows.categories.length > 0 ? undefined : newCategoryButton('labelled')} />;
    }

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

    return (
        <SharedLibraryContext value={shared}>
            <ReadActionsContext value={readActions}>
                <LayoutActionsContext value={layoutActions}>
                    <ArrangeKitContext value={DRAG_KIT}>
                        <AddFeedContext value={openAddFeed}>
                            <SettingsBackContext value={back}>
                                <AppShell
                                    homeHref={READER_HOME}
                                    sections={READER_SECTIONS}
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
                                    commands={commands}
                                    onJump={(href) => focusPageHeading({ href })}
                                    feedback={
                                        <ShellToast
                                            announcement={announcement}
                                            toast={
                                                toast && (
                                                    <Toast
                                                        key={toast.id}
                                                        tone={toast.tone}
                                                        icon={toast.icon}
                                                        lead={toast.lead}
                                                        spoken={toast.spoken}
                                                        onUndo={toast.onUndo}
                                                        onRetry={toast.onRetry}
                                                        onDismiss={feedback.dismiss}
                                                        windowMs={toast.windowMs}
                                                    >
                                                        {toast.message}
                                                    </Toast>
                                                )
                                            }
                                        />
                                    }
                                >
                                    {children}
                                </AppShell>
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
                </LayoutActionsContext>
            </ReadActionsContext>
        </SharedLibraryContext>
    );
}

// The shell while the categories load: no current entry, since reading the URL would suspend on /c/[categoryId].
export function ReaderShellFallback({ account }: { account: ReactNode }) {
    return (
        <ShellFrame
            homeHref={READER_HOME}
            sections={READER_SECTIONS}
            account={account}
            headerEnd={<HeaderAccount account={account} />}
            sidebarAction={<ForPath settings={null} reader={SIDEBAR_ADD_FEED} />}
            nav={
                <ForPath
                    settings={<SettingsNav back={backTarget(READER_HOME, { categories: [], feeds: [] })} homeHref={SETTINGS_HOME} pages={SETTINGS_SECTIONS} />}
                    reader={
                        <>
                            {DRAWER_ADD_FEED}
                            <ShellCategoryList heading="Reading" isHeadingHidden notice={<CategoryRowsSkeleton />} />
                        </>
                    }
                />
            }
        >
            {null}
        </ShellFrame>
    );
}

// The fallback can't read the URL on a category's page (it suspends while prerendering), so only this part waits for it,
// showing the reader's version meanwhile. On Settings' paths it resolves while prerendering, so their first HTML has Settings'.
function ForPath({ settings, reader }: { settings: ReactNode; reader: ReactNode }) {
    return (
        <Suspense fallback={reader}>
            <PathChoice settings={settings} reader={reader} />
        </Suspense>
    );
}

function PathChoice({ settings, reader }: { settings: ReactNode; reader: ReactNode }) {
    return isSettingsPath(usePathname()) ? settings : reader;
}

// The account at the header's end from lg up; below lg it is in the drawer.
function HeaderAccount({ account }: { account: ReactNode }) {
    return <div className="flex items-center max-lg:hidden">{account}</div>;
}

// Beside the sidebar's toggle (lg up); the fallback draws it too, so nothing moves when the shell arrives.
const SIDEBAR_ADD_FEED = <AddFeedButton className="flex-1 justify-center" />;

// At the top of the drawer, under its logo; the sidebar (lg up) has its own beside the toggle.
const DRAWER_ADD_FEED = <AddFeedButton className="w-full justify-center lg:hidden" />;

// Kept in a cookie, so the server draws the sidebar in the same order.
function rememberSort(sort: SidebarSort) {
    document.cookie = sidebarSortCookie(sort);
}
