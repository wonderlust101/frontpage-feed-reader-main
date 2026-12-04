'use client';

// The signed-in shell: it unwraps the reader's lists streamed from the layout and owns the sidebar's edits (create,
// rename, recolor, pin, arrange, delete with Undo); the README's "The sidebar" section describes each.

import { UNCATEGORIZED, type CategoryColor } from '@frontpage/shared';
import type { Route } from 'next';
import { usePathname } from 'next/navigation';
import { startTransition, use, useEffect, useLayoutEffect, useSyncExternalStore, type ReactNode } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { AppShell, ShellFrame } from '@/components/app-shell/app-shell';
import { announcementText, FeedbackProvider, useFeedback, useFeedbackActions } from '@/components/feedback/feedback-store';
import { ArrangeKitContext } from '@/components/app-shell/arrange/arrange-kit';
import { VIEW_COLOR, type ShellView } from '@/components/app-shell/nav-entries';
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
import { SortMenu } from '@/features/categories/components/sort-menu';
import { READER_HOME, readerCategoryHref, SETTINGS_HOME, SUBSCRIPTIONS_PAGE } from '@/lib/routes';
import { ArrangeTip } from './arrange-tip';
import { ReaderSession, type ReaderLists } from './reader-session';
import { SidebarDialogs } from './sidebar-dialogs';
import { isArrangeTipDue, markArrangeTipSeen, subscribeArrangeTip } from '../_lib/arrange-tip';
import { focusCategoryRow, focusFeedRows } from '../_lib/focus-category-row';
import { markSaved, openedCategory, shellRows, sidebarLookups } from '../_lib/sidebar-rows';
import { useReaderLibrary } from '../_hooks/use-reader-library';
import { useSidebarRename } from '../_hooks/use-sidebar-rename';
import { useSidebarRowActions } from '../_hooks/use-sidebar-row-actions';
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
    const pathname = usePathname();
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

    // A view of the whole list: drawn as a transition, in slices the browser can answer input between, so a long list
    // (a category of hundreds unfolded) never holds the page in one long task; the menu closes at once.
    function changeSort(next: SidebarSort) {
        startTransition(() => actions.setSort(next));
        document.cookie = sidebarSortCookie(next);
    }

    // `message` is read out; a move's toast already says it, so a dropped feed's row only shows "Filed".
    function showOnRow(href: string, word: string, message: string, filed?: { id: string; categoryId: string | null }) {
        actions.showOnRow({ href, word, filed });

        if (message)
            feedback.announce(message);
    }

    // `focusAt`: the row to focus, by its key where its href shows twice (a pinned feed's copy).
    function showSaved(href: string, message: string, focusAt = href) {
        showOnRow(href, 'Saved', message);
        focusCategoryRow(focusAt, href);
    }

    const isOnUncategorized = pathname === readerCategoryHref(UNCATEGORIZED);
    const feeds = library.subscriptions.state.subscriptions;
    const filed = saved?.filed;
    const shownSaved = !filed || feeds.some((feed) => feed.id === filed.id && feed.categoryId === filed.categoryId) ? saved : null;
    const lookups = sidebarLookups(state.categories, feeds);
    const { renameForm, startRename, editingKey } = useSidebarRename({ library, lookups, showSaved });
    const rows = shellRows({ state, feeds, pinEntries: library.pinEntries, sort, isOnUncategorized });
    const shellCategories = markSaved(rows.categories, shownSaved);
    const shellPinned = markSaved(rows.pinned, shownSaved);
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
                nav={
                    isSettings ? (
                        <SettingsNav backHref={READER_HOME} pages={SETTINGS_PAGES} />
                    ) : (
                        <ShellCategoryList
                            heading="Feeds"
                            rowMenu={rowMenu}
                            action={newCategoryButton('icon')}
                            form={form}
                            notice={panelNotice()}
                            rename={rename}
                            hasItems={state.itemTotal > 0}
                            expansion={expansion}
                            sort={<SortMenu sort={sort} onChange={changeSort} />}
                            labelNote={isTipDue && <ArrangeTip onClose={markArrangeTipSeen} />}
                            arrange={arrange}
                        />
                    )
                }
                foot={isSettings ? undefined : <NavRow href={SUBSCRIPTIONS_PAGE} label="Settings" lead={<Icon name="manage" />} color={VIEW_COLOR} isCurrent={false} />}
                places={READER_PLACES}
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
            <SidebarDialogs library={library} rows={rows} />
        </ArrangeKitContext>
    );
}

// The shell while the categories load: no current entry, since reading the URL would suspend on /user/c/[categoryId].
export function ReaderShellFallback({ account }: { account: ReactNode }) {
    return (
        <ShellFrame
            homeHref={READER_HOME}
            sections={READER_SECTIONS}
            account={account}
            headerEnd={<HeaderAccount account={account} />}
            nav={<ShellCategoryList heading="Feeds" notice={<CategoryRowsSkeleton />} />}
        >
            {null}
        </ShellFrame>
    );
}

// The account sits at the header's end from lg up; below it, only in the drawer.
function HeaderAccount({ account }: { account: ReactNode }) {
    return <div className="flex max-lg:hidden">{account}</div>;
}
