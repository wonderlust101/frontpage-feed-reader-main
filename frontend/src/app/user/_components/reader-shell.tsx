'use client';

// The signed-in shell. It waits for the reader's categories and subscriptions (streamed from the layout) and owns them
// from then on, for the sidebar and every page inside it. Quick changes happen in the sidebar itself: "+ New" opens a
// form at the top of the panel, Rename turns its row into the same form, and Delete asks first in a dialog, then offers
// Undo. A saved name shows "Saved" in its row for a moment. Pinned categories and feeds sit in their own group above the
// categories, in an order the reader sets from each row's Reorder ›. Settings takes the sidebar over with its own
// navigation.

import { UNCATEGORIZED, type CategoryColor, type PinTarget, type Subscription } from '@frontpage/shared';
import { usePathname, useRouter } from 'next/navigation';
import { use, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppShell } from '@/components/app-shell/app-shell';
import { VIEW_COLOR, type ShellCategory, type ShellView } from '@/components/app-shell/nav-entries';
import { NavRow } from '@/components/app-shell/nav-row';
import { SettingsNav } from '@/components/app-shell/settings-nav';
import { Icon } from '@/components/ui/icon';
import { Toast } from '@/components/ui/toast';
import { ACCOUNT_HOME } from '@/features/auth/redirect-target';
import { CategoriesContext } from '@/features/categories/categories-context';
import { CategoriesEmpty } from '@/features/categories/components/categories-empty';
import { CategoryForm } from '@/features/categories/components/category-form';
import { CategoryLoadError } from '@/features/categories/components/category-load-error';
import { CategoryRowMenu } from '@/features/categories/components/category-row-menu';
import { CategoryRowsSkeleton } from '@/features/categories/components/category-rows-skeleton';
import { DeleteCategoriesDialog } from '@/features/categories/components/delete-categories-dialog';
import { CreateCategoryForm, NewCategoryButton, type CreateDraft } from '@/features/categories/components/new-category';
import { fieldOrNone } from '@/features/categories/fields';
import { focusCategoryRow } from '@/features/categories/focus-category-row';
import {
    leastUsedField,
    movedOrder,
    READER_HOME,
    readerCategoryHref,
    readerShellCategories,
    type CategoryMove,
    type ReaderCategory,
} from '@/features/categories/reader-categories';
import { pinKey, pinnedOrder } from '@/features/pins/pins';
import { FeedRowMenu } from '@/features/subscriptions/components/feed-row-menu';
import { UnsubscribeDialog } from '@/features/subscriptions/components/unsubscribe-dialog';
import { readerFeedHref } from '@/features/subscriptions/reader-subscriptions';
import { SETTINGS_HOME, SUBSCRIPTIONS_PAGE } from '../_data/settings-pages';
import { ReaderLibraryContext, useReaderLibraryStore, type ReaderLibraryLists } from './reader-library';

type ReaderShellProps = {
    lists: Promise<ReaderLibraryLists>;
    account: ReactNode;
    children: ReactNode;
};

// Kept here rather than in the layout: a server file can't read values exported from a client file.
const READER_SECTIONS = [{ href: ACCOUNT_HOME, label: 'Feed', icon: 'all-items' }] satisfies ShellView[];

// Settings in the search's Go to list, found by its page's name too.
const READER_PLACES = [{ href: SUBSCRIPTIONS_PAGE, label: 'Settings', icon: 'manage', keywords: ['subscriptions', 'feeds', 'categories', 'manage'] }] satisfies ShellView[];

const SETTINGS_PAGES = [{ href: SUBSCRIPTIONS_PAGE, label: 'Subscriptions', icon: 'feed' }] satisfies { href: string; label: string; icon: 'feed' }[];

// How long a saved row says so.
const SAVED_MS = 2_000;

const EMPTY_DRAFT: CreateDraft = { name: '', pickedField: null };

export function ReaderShell({ lists, account, children }: ReaderShellProps) {
    const library = useReaderLibraryStore(use(lists));
    const store = library.categories;
    const { toast } = library.toasts;
    const router = useRouter();
    const pathname = usePathname();
    const { state } = store;
    const [isCreating, setIsCreating] = useState(false);
    // The forms' drafts live here: the panel and the phone drawer each draw the open form, and resizing across them
    // must carry over what was typed.
    const [createDraft, setCreateDraft] = useState<CreateDraft>(EMPTY_DRAFT);
    const [renamingId, setRenamingId] = useState<string | null>(null);
    const [renameDraft, setRenameDraft] = useState('');
    const [deleting, setDeleting] = useState<ReaderCategory | null>(null);
    const [unsubscribing, setUnsubscribing] = useState<Subscription | null>(null);
    const [saved, setSaved] = useState<{ href: string; message: string } | null>(null);
    const savedTimer = useRef<number | undefined>(undefined);

    useEffect(() => () => window.clearTimeout(savedTimer.current), []);

    // On Uncategorized's own page its row stays in the list even with no feeds, so the page is marked as the current
    // place instead of nothing.
    const isOnUncategorized = pathname === readerCategoryHref(UNCATEGORIZED);
    const shellState = state.uncategorized || !isOnUncategorized ? state : { ...state, uncategorized: { unread: 0 } };
    const shellCategories = readerShellCategories(shellState).map((entry) => (entry.href === saved?.href ? { ...entry, saved: true } : entry));
    const feeds = library.subscriptions.state.subscriptions;
    const pins = pinnedOrder(library.pinEntries);
    const pinKeys = pins.map(pinKey);
    const unpinnedCategories = state.categories.filter((category) => category.pinPosition === null);
    const feedUnread = new Map(state.feeds.map((count) => [count.feedId, count.unread]));
    const pinnedRows: ShellCategory[] = pins.flatMap((pin) => {
        const category = pin.type === 'category' ? state.categories.find((entry) => entry.id === pin.id) : undefined;
        const feed = pin.type === 'feed' ? feeds.find((entry) => entry.id === pin.id) : undefined;

        if (category)
            return [pinnedCategoryRow(category)];

        return feed ? [pinnedFeedRow(feed)] : [];
    });
    const shellPinned = pinnedRows.map((entry) => (entry.href === saved?.href ? { ...entry, saved: true } : entry));

    function pinnedCategoryRow(category: ReaderCategory): ShellCategory {
        return { href: readerCategoryHref(category.id), name: category.name, color: fieldOrNone(category.color ?? undefined).color, count: category.unread };
    }

    // A pinned feed wears its category's field, with its own unread count.
    function pinnedFeedRow(feed: Subscription): ShellCategory {
        const field = fieldOrNone(state.categories.find((entry) => entry.id === feed.categoryId)?.color ?? undefined);

        const count = feedUnread.get(feed.feedId) ?? 0;

        return { href: readerFeedHref(feed.feedId), name: feed.title, color: field.color, count, tile: feedInitial(feed.title) };
    }

    function readerCategory(shellCategory: ShellCategory) {
        return state.categories.find((entry) => readerCategoryHref(entry.id) === shellCategory.href);
    }

    function showSaved(href: string, message: string) {
        window.clearTimeout(savedTimer.current);
        setSaved({ href, message });
        savedTimer.current = window.setTimeout(() => setSaved(null), SAVED_MS);
        focusCategoryRow(href);
    }

    async function create(name: string, color: CategoryColor | null) {
        const result = await store.create(name, color);

        if ('href' in result) {
            setIsCreating(false);
            setCreateDraft(EMPTY_DRAFT);
            showSaved(result.href, `Created ${name}.`);
        }

        return result;
    }

    function cancelCreate() {
        setIsCreating(false);
        setCreateDraft(EMPTY_DRAFT);
        // Back to "+ New", in the panel or the drawer, whichever is on screen.
        requestAnimationFrame(() => Array.from(document.querySelectorAll<HTMLElement>('[data-new-category]')).find((button) => button.checkVisibility())?.focus());
    }

    function renameForm(shellCategory: ShellCategory) {
        const category = readerCategory(shellCategory);

        if (!category || category.id !== renamingId)
            return null;

        async function save(name: string) {
            if (name === category?.name) {
                setRenamingId(null);
                focusCategoryRow(shellCategory.href);

                return undefined;
            }

            const problem = category && (await store.rename(category, name));

            if (!problem) {
                setRenamingId(null);
                showSaved(shellCategory.href, `Renamed to ${name}.`);
            }

            return problem;
        }

        return (
            <CategoryForm
                label="Rename"
                name={renameDraft}
                onNameChange={setRenameDraft}
                submitLabel="Save"
                busyLabel="Saving…"
                onSubmit={save}
                onCancel={() => {
                    setRenamingId(null);
                    focusCategoryRow(shellCategory.href);
                }}
            />
        );
    }

    function startRename(category: ReaderCategory) {
        setRenameDraft(category.name);
        setRenamingId(category.id);
    }

    // Uncategorized isn't a category the reader made, so it has no menu.
    function rowMenu(shellCategory: ShellCategory) {
        const category = readerCategory(shellCategory);
        const feed = category ? undefined : feeds.find((entry) => readerFeedHref(entry.feedId) === shellCategory.href);

        if (category)
            return categoryMenu(category);

        return feed ? feedMenu(feed) : null;
    }

    // A pinned category moves among the pins; any other among the categories the list shows (pinned ones sit above).
    function categoryMenu(category: ReaderCategory) {
        const isPinned = category.pinPosition !== null;
        const target: PinTarget = { type: 'category', id: category.id };
        const index = unpinnedCategories.indexOf(category);
        const shown = new Set(unpinnedCategories.map((entry) => entry.id));
        const reorder = isPinned
            ? pinMoves(target)
            : { onMove: (move: CategoryMove) => store.move(category, move, shown), first: index === 0, last: index === unpinnedCategories.length - 1 };

        return (
            <CategoryRowMenu
                category={{ name: category.name, fieldId: category.color ?? 'none', isPinned }}
                onRecolor={(fieldId) => void store.recolor(category, fieldId === 'none' ? null : fieldId)}
                reorder={reorder}
                onTogglePin={() => togglePin(target, isPinned, readerCategoryHref(category.id))}
                onRename={() => startRename(category)}
                onMarkAllRead={() => void library.markAllRead({ category: category.id }, category.name)}
                settingsHref={`${SUBSCRIPTIONS_PAGE}?view=feeds&category=${category.id}`}
                onDelete={() => setDeleting(category)}
            />
        );
    }

    // Only pinned feeds have rows in the sidebar for now; their own rows under each category come with the nested list.
    function feedMenu(feed: Subscription) {
        const target: PinTarget = { type: 'feed', id: feed.id };

        return (
            <FeedRowMenu
                place="sidebar"
                feed={{ title: feed.title, siteUrl: feed.siteUrl, categoryId: feed.categoryId, isPinned: true }}
                destinations={library.destinations}
                reorder={pinMoves(target)}
                onTogglePin={() => togglePin(target, true, READER_HOME)}
                onMove={(categoryId) => void library.subscriptions.move([feed], categoryId)}
                onMarkAllRead={() => void library.markAllRead({ feed: feed.feedId }, feed.title)}
                settingsHref={`${SUBSCRIPTIONS_PAGE}?view=feeds&category=${feed.categoryId ?? UNCATEGORIZED}`}
                onUnsubscribe={() => setUnsubscribing(feed)}
            />
        );
    }

    // Reorder › on a pinned row: the whole pinned order is sent, as the server takes it.
    function pinMoves(target: PinTarget) {
        const key = pinKey(target);
        const index = pinKeys.indexOf(key);
        const byKey = new Map(pins.map((pin) => [pinKey(pin), { type: pin.type, id: pin.id }]));

        function onMove(move: CategoryMove) {
            const order = movedOrder(pinKeys, key, move);

            if (order !== pinKeys)
                void library.pins.reorder(order.flatMap((entry) => byKey.get(entry) ?? []));
        }

        return { onMove, first: index === 0, last: index === pinKeys.length - 1 };
    }

    // The row changes group (Pinned or Categories), so focus follows it there; an unpinned feed has no row left, so focus
    // goes to All items.
    function togglePin(target: PinTarget, isPinned: boolean, focusHref: string) {
        void (isPinned ? library.pins.unpin([target]) : library.pins.pin([target]));
        focusCategoryRow(focusHref, READER_HOME);
    }

    function confirmUnsubscribe() {
        if (!unsubscribing)
            return;

        const feed = unsubscribing;

        setUnsubscribing(null);

        // Its page would show a feed no longer followed.
        if (window.location.pathname === readerFeedHref(feed.feedId))
            router.push(ACCOUNT_HOME);

        void library.subscriptions.unsubscribe([feed]);
        focusCategoryRow(READER_HOME);
    }

    function confirmDelete() {
        if (!deleting)
            return;

        const href = readerCategoryHref(deleting.id);
        const index = state.categories.findIndex((entry) => entry.id === deleting.id);
        const neighbor = state.categories[index + 1] ?? state.categories[index - 1];

        setDeleting(null);

        // Its page would show a category that no longer exists; home still lists its feeds' items.
        if (window.location.pathname === href)
            router.push(ACCOUNT_HOME);

        void store.remove([deleting]);
        focusCategoryRow(...(neighbor ? [readerCategoryHref(neighbor.id)] : []), ACCOUNT_HOME);
    }

    function panelNotice() {
        if (state.status === 'error')
            return <CategoryLoadError onRetry={store.reload} />;

        if (state.categories.length > 0)
            return undefined;

        return <CategoriesEmpty />;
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
                    onDraftChange={setCreateDraft}
                    onCreate={create}
                    onCancel={cancelCreate}
                />
            )}
            <p role="status" className="sr-only">
                {saved?.message}
            </p>
        </>
    );

    return (
        <ReaderLibraryContext value={library}>
            <CategoriesContext value={state.categories}>
                <AppShell
                    homeHref={ACCOUNT_HOME}
                    sections={READER_SECTIONS}
                    categories={shellCategories}
                    pinned={shellPinned}
                    account={account}
                    headerEnd={<HeaderAccount account={account} />}
                    rowMenu={rowMenu}
                    nav={isSettings ? <SettingsNav backHref={ACCOUNT_HOME} pages={SETTINGS_PAGES} /> : undefined}
                    foot={isSettings ? undefined : <NavRow href={SUBSCRIPTIONS_PAGE} label="Settings" lead={<Icon name="manage" />} color={VIEW_COLOR} isCurrent={false} />}
                    places={READER_PLACES}
                    panel={{
                        heading: 'Feeds',
                        action: <NewCategoryButton expanded={isCreating} onClick={() => (isCreating ? cancelCreate() : setIsCreating(true))} />,
                        form,
                        notice: panelNotice(),
                        rowEditor: renameForm,
                        onRowRename: (shellCategory) => {
                            const category = readerCategory(shellCategory);

                            if (category)
                                startRename(category);
                        },
                        hasItems: state.itemTotal > 0,
                    }}
                    toast={
                        toast && (
                            <Toast
                                key={toast.id}
                                tone={toast.tone}
                                icon={toast.icon}
                                lead={toast.lead}
                                onUndo={toast.onUndo}
                                onRetry={toast.onRetry}
                                onDismiss={library.toasts.dismiss}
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
                    onCancel={() => setDeleting(null)}
                />
                <UnsubscribeDialog titles={unsubscribing ? [unsubscribing.title] : []} onConfirm={confirmUnsubscribe} onCancel={() => setUnsubscribing(null)} />
            </CategoriesContext>
        </ReaderLibraryContext>
    );
}

// The shell while the categories load: no current entry, since reading the URL would suspend on /user/c/[id].
export function ReaderShellFallback({ account }: { account: ReactNode }) {
    return (
        <AppShell
            homeHref={ACCOUNT_HOME}
            sections={READER_SECTIONS}
            account={account}
            headerEnd={<HeaderAccount account={account} />}
            markPlace={false}
            panel={{ heading: 'Feeds', action: <NewCategoryButton disabled />, notice: <CategoryRowsSkeleton /> }}
        >
            {null}
        </AppShell>
    );
}

// A feed's letter for its tile: the first character of its title.
function feedInitial(title: string): string {
    return title.trim().charAt(0).toUpperCase() || '·';
}

// The account sits at the header's end from lg up; below it, only in the drawer.
function HeaderAccount({ account }: { account: ReactNode }) {
    return <div className="flex max-lg:hidden">{account}</div>;
}
