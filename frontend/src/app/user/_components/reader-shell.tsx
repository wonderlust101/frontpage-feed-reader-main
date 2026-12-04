'use client';

// The signed-in shell: it unwraps the reader's lists streamed from the layout and owns the sidebar's edits (create,
// rename, recolor, pin, arrange, delete with Undo); the README's "The sidebar" section describes each.

import { UNCATEGORIZED, type CategoryColor } from '@frontpage/shared';
import type { Route } from 'next';
import { usePathname, useRouter } from 'next/navigation';
import { startTransition, use, useEffect, useLayoutEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { AppShell } from '@/components/app-shell/app-shell';
import { announcementText, FeedbackProvider, useFeedback, useFeedbackActions } from '@/components/feedback/feedback-store';
import { ArrangeKitContext } from '@/components/app-shell/arrange-kit';
import { VIEW_COLOR, type ShellView } from '@/components/app-shell/nav-entries';
import { NavRow } from '@/components/app-shell/nav-row';
import { DRAG_KIT } from '@/components/app-shell/sidebar-arrange';
import { SettingsNav } from '@/components/app-shell/settings-nav';
import { Icon } from '@/components/ui/icon';
import { Toast } from '@/components/feedback/toast';
import { CategoriesEmpty } from '@/features/categories/components/categories-empty';
import { CategoryLoadError } from '@/features/categories/components/category-load-error';
import { CategoryRowsSkeleton } from '@/features/categories/components/category-rows-skeleton';
import { DeleteCategoriesDialog } from '@/features/categories/components/delete-categories-dialog';
import { CreateCategoryForm, NewCategoryButton } from '@/features/categories/components/new-category';
import { leastUsedField } from '@/features/categories/reader-categories';
import { sidebarSortCookie, type SidebarSort } from '@/features/categories/sidebar-sort';
import { SortMenu } from '@/features/categories/components/sort-menu';
import { UnsubscribeDialog } from '@/features/subscriptions/components/unsubscribe-dialog';
import { READER_HOME, readerCategoryHref, readerFeedHref, SETTINGS_HOME, SUBSCRIPTIONS_PAGE } from '@/lib/routes';
import { ArrangeTip } from './arrange-tip';
import { ReaderSession, type ReaderLists } from './reader-session';
import { isArrangeTipDue, markArrangeTipSeen, subscribeArrangeTip } from '../_lib/arrange-tip';
import { focusCategoryRow, focusFeedRows } from '../_lib/focus-category-row';
import { markSaved, openedCategory, shellRows, sidebarLookups } from '../_lib/sidebar-rows';
import { useReaderLibrary } from '../_lib/use-reader-library';
import { useSidebarRename } from '../_lib/use-sidebar-rename';
import { useSidebarRowActions } from '../_lib/use-sidebar-row-actions';
import { SidebarStoreProvider, useSidebar, useSidebarStore } from '../_lib/sidebar-store';

interface ReaderShellLists extends ReaderLists { sidebarSort: SidebarSort; readerKey: string }

interface ReaderShellProps {
    lists: Promise<ReaderShellLists>;
    account: ReactNode;
    children: ReactNode;
}

// Kept here rather than in the layout: a server file can't read values exported from a client file.
const READER_SECTIONS = [{ href: READER_HOME, label: 'Feed', icon: 'all-items' }] satisfies ShellView[];

// Settings in the search's Go to list, found by its page's name too.
const READER_PLACES = [{ href: SUBSCRIPTIONS_PAGE, label: 'Settings', icon: 'manage', keywords: ['subscriptions', 'feeds', 'categories', 'manage'] }] satisfies ShellView[];

const SETTINGS_PAGES = [{ href: SUBSCRIPTIONS_PAGE, label: 'Subscriptions', icon: 'feed' }] satisfies { href: Route; label: string; icon: 'feed' }[];

export function ReaderShell({ lists, account, children }: ReaderShellProps) {
    const initial = use(lists);
    const pathname = usePathname();
    // Drawn open by the server too, so a feed's page never shows its category folded first.
    const openCategory = openedCategory(pathname, initial.subscriptions?.subscriptions ?? []);

    return (
        <ReaderSession key={initial.readerKey} lists={initial}>
            <FeedbackProvider>
                <SidebarStoreProvider init={{ sort: initial.sidebarSort, pathname, openCategory }}>
                    <ReaderShellContent account={account}>{children}</ReaderShellContent>
                </SidebarStoreProvider>
            </FeedbackProvider>
        </ReaderSession>
    );
}

function ReaderShellContent({ account, children }: { account: ReactNode; children: ReactNode }) {
    const sidebar = useSidebarStore();
    // After a change, focus lands on this sidebar's rows; Settings hands the library its own.
    const library = useReaderLibrary({
        focus: {
            categories: (ids) => focusCategoryRow(...ids.map((id) => readerCategoryHref(id)), READER_HOME),
            feeds: (feeds) => focusFeedRows(feeds, sidebar.getState().expanded),
            home: () => focusCategoryRow(READER_HOME),
        },
    });
    const store = library.categories;
    const feedback = useFeedbackActions();
    const toast = useFeedback((state) => state.queue.shown);
    const announcement = useFeedback(announcementText);
    const router = useRouter();
    const pathname = usePathname();
    const { state } = store;
    const { actions } = sidebar.getState();
    const { sort, isCreating, createDraft, expanded, deleting, unsubscribing, saved } = useSidebar(
        useShallow((state) => ({
            sort: state.sort,
            isCreating: state.isCreating,
            createDraft: state.createDraft,
            expanded: state.expanded,
            deleting: state.deleting,
            unsubscribing: state.unsubscribing,
            saved: state.saved,
        })),
    );
    // The touch tip on moving a row, until the first move (or its close); never drawn by the server.
    const isTipDue = useSyncExternalStore(subscribeArrangeTip, isArrangeTipDue, () => false);

    const isOnUncategorized = pathname === readerCategoryHref(UNCATEGORIZED);
    const feeds = library.subscriptions.state.subscriptions;
    const filed = saved?.filed;
    const shownSaved = !filed || feeds.some((feed) => feed.id === filed.id && feed.categoryId === filed.categoryId) ? saved : null;
    const lookups = sidebarLookups(state.categories, feeds);
    const { renameForm, startRename } = useSidebarRename({ library, lookups, showSaved });
    // Built again only when the library or the sort changes: a row kept from the last render doesn't redraw, so a toast,
    // an announcement or "Saved" coming and going leaves the list alone. The rows' menus act on the same library and sort,
    // so this is also their revision (`menuRevision`).
    const rows = useMemo(
        () => shellRows({ state, feeds, pinEntries: library.pinEntries, sort, isOnUncategorized }),
        [state, feeds, library.pinEntries, sort, isOnUncategorized],
    );
    const shellCategories = markSaved(rows.categories, shownSaved);
    const shellPinned = markSaved(rows.pinned, shownSaved);
    const { rowMenu, arrange } = useSidebarRowActions({ library, rows, lookups, sort, isTipDue, changeSort, showOnRow, startRename });

    // On a feed's page, its category opens (once per page, so the reader can still fold it), unless the feed is pinned:
    // its pin is already in view, and is the row marked as the page. Before paint, so the row never shows folded first.
    useLayoutEffect(() => {
        actions.openPage(pathname, openedCategory(pathname, feeds));
    }, [actions, pathname, feeds]);

    useEffect(() => actions.dispose, [actions]);

    // A view of the whole list: drawn as a transition, in slices the browser can answer input between, so a long list
    // (a category of hundreds unfolded) never holds the page in one long task; the menu closes at once.
    function changeSort(next: SidebarSort) {
        startTransition(() => actions.setSort(next));
        document.cookie = sidebarSortCookie(next);
    }

    // `focusAt`: the row to focus, by its key where its href shows twice (a pinned feed's copy).
    function showSaved(href: string, message: string, focusAt = href) {
        showOnRow(href, 'Saved', message);
        focusCategoryRow(focusAt, href);
    }

    // `message` is read out; a move's toast already says it, so a dropped feed's row only shows "Filed".
    function showOnRow(href: string, word: string, message: string, filed?: { id: string; categoryId: string | null }) {
        actions.showOnRow({ href, word, filed });

        if (message)
            feedback.announce(message);
    }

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
        requestAnimationFrame(() => Array.from(document.querySelectorAll<HTMLElement>('[data-new-category]')).find((button) => button.checkVisibility())?.focus());
    }

    function confirmUnsubscribe() {
        if (!unsubscribing)
            return;

        const feed = unsubscribing;

        actions.confirmUnsubscribe(null);

        // Its page would show a feed no longer followed.
        if (pathname === readerFeedHref(feed.feedId))
            router.push(READER_HOME);

        void library.subscriptions.unsubscribe([feed]);
        focusCategoryRow(READER_HOME);
    }

    function confirmDelete() {
        if (!deleting)
            return;

        const href = readerCategoryHref(deleting.id);
        // The next row on screen in its own group (the pins, or the categories in the sort), else the one before.
        const pinnedHrefs = new Set(rows.pinned.map((row) => row.href));
        const ownRows = rows.categories.filter((row) => !row.icon && !pinnedHrefs.has(row.href));
        const group = (deleting.pinPosition === null ? ownRows : rows.pinned).map((row) => row.href);
        const index = group.indexOf(href);
        const neighbor = group[index + 1] ?? group[index - 1];

        actions.confirmDelete(null);

        // Its page would show a category that no longer exists; home still lists its feeds' items.
        if (pathname === href)
            router.push(READER_HOME);

        void store.remove([deleting]);
        focusCategoryRow(...(neighbor ? [neighbor] : []), READER_HOME);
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

        return <CategoriesEmpty action={newCategoryButton('labelled')} />;
    }

    const suggestedField = leastUsedField(state.categories.map((category) => category.color));
    const isSettings = pathname === SETTINGS_HOME || pathname.startsWith(`${SETTINGS_HOME}/`);
    const deletingFeeds = library.subscriptions.state.subscriptions.filter((subscription) => deleting && subscription.categoryId === deleting.id).length;

    const form = (
        <>
            {isCreating && (
                <CreateCategoryForm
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
        <ArrangeKitContext value={DRAG_KIT}>
            <AppShell
                homeHref={READER_HOME}
                sections={READER_SECTIONS}
                categories={shellCategories}
                pinned={shellPinned}
                account={account}
                headerEnd={<HeaderAccount account={account} />}
                rowMenu={rowMenu}
                nav={isSettings ? <SettingsNav backHref={READER_HOME} pages={SETTINGS_PAGES} /> : undefined}
                foot={isSettings ? undefined : <NavRow href={SUBSCRIPTIONS_PAGE} label="Settings" lead={<Icon name="manage" />} color={VIEW_COLOR} isCurrent={false} />}
                places={READER_PLACES}
                panel={{
                    heading: 'Feeds',
                    action: newCategoryButton('icon'),
                    form,
                    notice: panelNotice(),
                    rowEditor: renameForm,
                    onRowRename: (row, group) => {
                        if (lookups.category(row) || lookups.feed(row))
                            startRename(row, group);
                    },
                    hasItems: state.itemTotal > 0,
                    expanded,
                    onToggleExpanded: actions.toggleExpanded,
                    sort: <SortMenu sort={sort} onChange={changeSort} />,
                    labelNote: isTipDue && <ArrangeTip onClose={markArrangeTipSeen} />,
                    arrange,
                    menuRevision: rows,
                }}
                announcement={announcement}
                toast={
                    toast && (
                        <Toast
                            key={toast.id}
                            tone={toast.tone}
                            icon={toast.icon}
                            lead={toast.lead}
                            onUndo={toast.onUndo}
                            onRetry={toast.onRetry}
                            onDismiss={feedback.dismiss}
                            windowMs={toast.windowMs}
                        >
                            {toast.message}
                        </Toast>
                    )
                }
            >
                {children}
            </AppShell>
            <DeleteCategoriesDialog
                names={deleting ? [deleting.name] : []}
                feedCount={deletingFeeds}
                onConfirm={confirmDelete}
                onCancel={() => actions.confirmDelete(null)}
            />
            <UnsubscribeDialog
                titles={unsubscribing ? [unsubscribing.title] : []}
                onConfirm={confirmUnsubscribe}
                onCancel={() => actions.confirmUnsubscribe(null)}
            />
        </ArrangeKitContext>
    );
}

// The shell while the categories load: no current entry, since reading the URL would suspend on /user/c/[categoryId].
export function ReaderShellFallback({ account }: { account: ReactNode }) {
    return (
        <AppShell
            homeHref={READER_HOME}
            sections={READER_SECTIONS}
            account={account}
            headerEnd={<HeaderAccount account={account} />}
            markPlace={false}
            panel={{ heading: 'Feeds', notice: <CategoryRowsSkeleton /> }}
        >
            {null}
        </AppShell>
    );
}

// The account sits at the header's end from lg up; below it, only in the drawer.
function HeaderAccount({ account }: { account: ReactNode }) {
    return <div className="flex max-lg:hidden">{account}</div>;
}
