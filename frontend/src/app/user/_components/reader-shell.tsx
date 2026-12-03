'use client';

// The signed-in shell. It waits for the reader's categories and subscriptions (streamed from the layout) and owns them
// from then on, for the sidebar and every page inside it. Quick changes happen in the sidebar itself: "New category"
// opens a form at the top of the panel, Rename turns its row into the same form, and Delete asks first in a dialog, then
// offers Undo. A saved name shows "Saved" in its row for a moment, and a category a feed was dropped on "Filed". Pinned
// categories and feeds sit in their own group above the categories, in an order the reader sets from each row's
// Reorder ›, Alt+↑/↓ or a drag. The categories follow the reader's ⇅ sort (kept in a cookie) and unfold to their feeds;
// a feed dragged onto a category is filed there, with Undo. A reorder has no toast; a screen reader hears where it went.
// Settings takes the sidebar over with its own navigation.

import { MAX_CUSTOM_TITLE_LENGTH, UNCATEGORIZED, type CategoryColor, type PinTarget, type Subscription } from '@frontpage/shared';
import { usePathname, useRouter } from 'next/navigation';
import { startTransition, use, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AppShell } from '@/components/app-shell/app-shell';
import { announcementText, FeedbackProvider, useFeedback, useFeedbackActions } from '@/components/app-shell/feedback-store';
import type { RowGroup } from '@/components/app-shell/category-list';
import { VIEW_COLOR, type ShellCategory, type ShellView } from '@/components/app-shell/nav-entries';
import { NavRow } from '@/components/app-shell/nav-row';
import { ArrangeKitContext, rowKey, type Arrange } from '@/components/app-shell/arrange-kit';
import { DRAG_KIT } from '@/components/app-shell/sidebar-arrange';
import { SettingsNav } from '@/components/app-shell/settings-nav';
import { Icon } from '@/components/ui/icon';
import { Toast } from '@/components/ui/toast';
import { ACCOUNT_HOME } from '@/features/auth/redirect-target';
import { CategoriesEmpty } from '@/features/categories/components/categories-empty';
import { CategoryForm, type FormProblem } from '@/features/categories/components/category-form';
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
    type ReaderCategoriesState,
    type ReaderCategory,
} from '@/features/categories/reader-categories';
import { sidebarSortCookie, SORTED_BY, sortedFeeds, sortedRows, type SidebarSort } from '@/features/categories/sidebar-sort';
import { SortMenu } from '@/features/categories/components/sort-menu';
import { ArrangeTip } from '@/features/categories/components/arrange-tip';
import { isArrangeTipDue, markArrangeTipSeen, subscribeArrangeTip } from '@/features/categories/arrange-tip';
import { orderWithPinAt, pinKey, pinnedOrder, type PinEntry } from '@/features/pins/pins';
import { FeedRowMenu } from '@/features/subscriptions/components/feed-row-menu';
import { UnsubscribeDialog } from '@/features/subscriptions/components/unsubscribe-dialog';
import { readerFeedHref } from '@/features/subscriptions/reader-subscriptions';
import { SETTINGS_HOME, SUBSCRIPTIONS_PAGE } from '../_data/settings-pages';
import { ReaderSession } from '../_lib/reader-session';
import { isBusyElsewhere, revealRow } from '../_lib/reveal-row';
import { ReaderLibraryContext, useReaderLibraryStore, type ReaderLibraryLists } from './reader-library';

type ReaderShellLists = ReaderLibraryLists & { sidebarSort: SidebarSort; readerKey: string };

type ReaderShellProps = {
    lists: Promise<ReaderShellLists>;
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
    const initial = use(lists);

    return (
        <ReaderSession key={initial.readerKey} lists={initial}>
            <FeedbackProvider>
                <ReaderShellContent initial={initial} account={account}>
                    {children}
                </ReaderShellContent>
            </FeedbackProvider>
        </ReaderSession>
    );
}

function ReaderShellContent({ initial, account, children }: { initial: ReaderShellLists; account: ReactNode; children: ReactNode }) {
    const library = useReaderLibraryStore();
    const store = library.categories;
    const feedback = useFeedbackActions();
    const toast = useFeedback((state) => state.queue.shown);
    const announcement = useFeedback(announcementText);
    const router = useRouter();
    const pathname = usePathname();
    const { state } = store;
    const [isCreating, setIsCreating] = useState(false);
    // The forms' drafts live here: the panel and the phone drawer each draw the open form, and resizing across them
    // must carry over what was typed.
    const [createDraft, setCreateDraft] = useState<CreateDraft>(EMPTY_DRAFT);
    // The row being renamed, and in which group: a pinned feed has a second row under its category.
    const [renaming, setRenaming] = useState<{ href: string; group: RowGroup } | null>(null);
    const [renameDraft, setRenameDraft] = useState('');
    // Why the server refused the rename now reopened, shown in its field.
    const [renameProblem, setRenameProblem] = useState<FormProblem | undefined>();
    const [sort, setSort] = useState<SidebarSort>(initial.sidebarSort);
    // The touch tip on moving a row, until the first move (or its close); never drawn by the server.
    const isTipDue = useSyncExternalStore(subscribeArrangeTip, isArrangeTipDue, () => false);
    // The categories showing their feeds, for this visit. A feed's page opens its category, so its row is in view.
    const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
    const [openedFor, setOpenedFor] = useState<string | null>(null);
    // The open categories as they are now, for focus after an action from a row's menu, which a kept row draws from an
    // earlier render (see the Row memo in CategoryList).
    const expandedRef = useRef(expanded);

    useEffect(() => {
        expandedRef.current = expanded;
    });

    const [deleting, setDeleting] = useState<ReaderCategory | null>(null);
    const [unsubscribing, setUnsubscribing] = useState<Subscription | null>(null);
    // Whether a form or dialog is open, for a rename refused later; read when the answer comes, not when it was asked.
    const busyRef = useRef(false);

    useEffect(() => {
        busyRef.current = isCreating || renaming !== null || deleting !== null || unsubscribing !== null;
    });

    // `filed`: a feed dropped on the row, whose "Filed" lasts only while the feed is still there (Undo takes it back).
    const [saved, setSaved] = useState<{ href: string; word: string; filed?: { id: string; categoryId: string | null } } | null>(null);
    const savedTimer = useRef<number | undefined>(undefined);

    useEffect(() => () => window.clearTimeout(savedTimer.current), []);

    const isOnUncategorized = pathname === readerCategoryHref(UNCATEGORIZED);
    const feeds = library.subscriptions.state.subscriptions;
    const filed = saved?.filed;
    const shownSaved = !filed || feeds.some((feed) => feed.id === filed.id && feed.categoryId === filed.categoryId) ? saved : null;
    const pins = pinnedOrder(library.pinEntries);
    const pinKeys = pins.map(pinKey);
    const unpinnedCategories = state.categories.filter((category) => category.pinPosition === null);
    // Rows find their category or feed by href: every row asks, so a scan of a thousand feeds each time would add up.
    const categoriesByHref = new Map(state.categories.map((category) => [readerCategoryHref(category.id), category]));
    const feedsByHref = new Map(feeds.map((feed) => [readerFeedHref(feed.feedId), feed]));
    // Built again only when the library or the sort changes: a row kept from the last render doesn't redraw, so a toast,
    // an announcement or "Saved" coming and going leaves the list alone. The rows' menus act on the same library and sort,
    // so this is also their revision (`menuRevision`).
    const rows = useMemo(
        () => shellRows({ state, feeds, pinEntries: library.pinEntries, sort, isOnUncategorized }),
        [state, feeds, library.pinEntries, sort, isOnUncategorized],
    );
    const shellCategories = markSaved(rows.categories);
    const shellPinned = markSaved(rows.pinned);
    // Move to category › lists the categories as the sidebar groups them, a rule between: Uncategorized, the pinned ones,
    // then the rest in the sort (Settings keeps its own list, Uncategorized last).
    const destinationsById = new Map(library.destinations.map((destination) => [destination.id, destination]));
    const destinations = [
        [null],
        pins.flatMap((pin) => (pin.type === 'category' ? [pin.id] : [])),
        rows.shownCategories.flatMap((category) => (category.pinPosition === null ? [category.id] : [])),
    ]
        .filter((ids) => ids.length > 0)
        .flatMap((ids, group) =>
            ids.flatMap((id, index) => {
                const destination = destinationsById.get(id);

                return destination ? [{ ...destination, startsGroup: group > 0 && index === 0 }] : [];
            }));

    // On a feed's page, its category opens (once per page, so the reader can still fold it), unless the feed is pinned:
    // its pin is already in view, and is the row marked as the page.
    if (openedFor !== pathname) {
        setOpenedFor(pathname);

        const shown = feeds.find((feed) => readerFeedHref(feed.feedId) === pathname);
        const categoryId = shown?.pinPosition === null ? shown.categoryId : null;

        if (categoryId && !expanded.has(readerCategoryHref(categoryId)))
            setExpanded(new Set([...expanded, readerCategoryHref(categoryId)]));
    }

    // The row just saved says so, wherever it shows (a pinned feed's row under its category too, and so that category's
    // row). Every other row stays the same object, so it doesn't redraw.
    function markSaved(entries: ShellCategory[]): ShellCategory[] {
        return entries.map((row) => {
            const feeds = row.feeds && markSaved(row.feeds);
            const isSaved = row.href === shownSaved?.href;
            const hasSavedFeed = feeds?.some((feed, index) => feed !== row.feeds?.[index]);

            return isSaved || hasSavedFeed ? { ...row, saved: isSaved ? shownSaved?.word : undefined, feeds } : row;
        });
    }

    function readerCategory(shellCategory: ShellCategory) {
        return categoriesByHref.get(shellCategory.href);
    }

    function readerFeed(shellCategory: ShellCategory) {
        return feedsByHref.get(shellCategory.href);
    }

    // A view of the whole list: drawn as a transition, in slices the browser can answer input between, so a long list
    // (a category of hundreds unfolded) never holds the page in one long task; the menu closes at once.
    function changeSort(next: SidebarSort) {
        startTransition(() => setSort(next));
        document.cookie = sidebarSortCookie(next);
    }

    // From the set as it is when applied: a row kept from an earlier render holds an earlier copy of this function.
    function toggleExpanded(href: string) {
        setExpanded((current) => {
            const next = new Set(current);

            if (!next.delete(href))
                next.add(href);

            return next;
        });
    }

    // `focusAt`: the row to focus, by its key where its href shows twice (a pinned feed's copy).
    function showSaved(href: string, message: string, focusAt = href) {
        showOnRow(href, 'Saved', message);
        focusCategoryRow(focusAt, href);
    }

    // `message` is read out; a move's toast already says it, so a dropped feed's row only shows "Filed".
    function showOnRow(href: string, word: string, message: string, filed?: { id: string; categoryId: string | null }) {
        window.clearTimeout(savedTimer.current);
        setSaved({ href, word, filed });
        savedTimer.current = window.setTimeout(() => setSaved(null), SAVED_MS);

        if (message)
            feedback.announce(message);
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

    // A category's name, or a feed's own title for this reader (empty goes back to the feed's title).
    function renameForm(row: ShellCategory, group: RowGroup) {
        if (renaming?.href !== row.href || renaming.group !== group)
            return null;

        const category = readerCategory(row);
        const feed = category ? undefined : readerFeed(row);

        if (!category && !feed)
            return null;

        // Back to the row renamed, by its key: a pinned feed's copy under its category shares its href with the pin.
        function done(message?: string) {
            const key = rowKey(group, row.href);

            setRenaming(null);

            if (message)
                showSaved(row.href, message, key);
            else
                focusCategoryRow(key, row.href);
        }

        async function save(name: string) {
            if (name === row.name) {
                done();

                return undefined;
            }

            // A name the server would refuse stays in the field; any other closes it and shows at once.
            if (category) {
                const problem = store.checkName(name, category.id);

                if (problem)
                    return problem;

                done(`Renamed to ${name}.`);
                void store.rename(category, name).then((refused) => refused && refuseRename(row, group, name, refused, category.name));

                return undefined;
            }

            if (!feed)
                return undefined;

            const problem = library.subscriptions.checkTitle(feed, name);

            if (problem)
                return { message: problem, onField: true };

            done(name ? `Renamed to ${name}.` : 'Back to its own title.');
            void library.subscriptions.rename(feed, name).then((refused) => {
                if (refused)
                    refuseRename(row, group, name, { message: refused, onField: true }, feed.title);
            });

            return undefined;
        }

        return (
            <CategoryForm
                label="Rename"
                name={renameDraft}
                onNameChange={setRenameDraft}
                initialProblem={renameProblem}
                submitLabel="Save"
                busyLabel="Saving…"
                onSubmit={save}
                onCancel={() => done()}
                {...(feed ? { maxLength: MAX_CUSTOM_TITLE_LENGTH, placeholder: feed.feedTitle } : {})}
            />
        );
    }

    function startRename(row: ShellCategory, group: RowGroup) {
        setRenameDraft(row.name);
        setRenameProblem(undefined);
        setRenaming({ href: row.href, group });
    }

    // A refused rename reopens its field with what was typed and why. When the reader is busy with another form or dialog
    // by then, that would take it from them: a toast says so instead, and its Try again reopens the field.
    function refuseRename(row: ShellCategory, group: RowGroup, typed: string, problem: FormProblem, oldName: string) {
        // The row said "Saved" when the field closed; it wasn't. Another row's flash stays (read as it is now, not as this
        // closure saw it). Its timer can run on: a newer flash would have reset it.
        setSaved((current) => (current?.href === row.href ? null : current));

        if (busyRef.current || isBusyElsewhere()) {
            feedback.show({
                tone: 'error',
                lead: 'Not renamed.',
                message: `${oldName} keeps its name. ${problem.message}`,
                onRetry: () => {
                    feedback.close();
                    reopenRename(row, group, typed, problem);
                },
            });

            return;
        }

        reopenRename(row, group, typed, problem);
    }

    // A feed's row under a folded category comes back into view first.
    function reopenRename(row: ShellCategory, group: RowGroup, typed: string, problem: FormProblem) {
        const feed = readerFeed(row);

        revealRow(() => {
            if (group === 'feeds' && feed)
                setExpanded((current) => new Set([...current, readerCategoryHref(feed.categoryId ?? UNCATEGORIZED)]));
        });
        setRenameDraft(typed);
        setRenameProblem(problem);
        setRenaming({ href: row.href, group });
    }

    // Uncategorized isn't a category the reader made, so it has no menu.
    function rowMenu(row: ShellCategory, group: RowGroup) {
        const category = readerCategory(row);
        const feed = category ? undefined : readerFeed(row);

        if (category)
            return categoryMenu(category, row, group);

        return feed ? feedMenu(feed, row, group) : null;
    }

    // A pinned category moves among the pins; any other among the categories the list shows (pinned ones sit above),
    // and only in Your order: under another sort, Reorder › says so and offers the way back.
    function categoryMenu(category: ReaderCategory, row: ShellCategory, group: RowGroup) {
        const isPinned = category.pinPosition !== null;
        const target: PinTarget = { type: 'category', id: category.id };
        const index = unpinnedCategories.indexOf(category);
        const reorder = isPinned
            ? pinMoves(target, row)
            : sort === 'yours'
                ? { onMove: (move: CategoryMove) => moveCategory(category, move), first: index === 0, last: index === unpinnedCategories.length - 1 }
                : undefined;

        return (
            <CategoryRowMenu
                announce={feedback.announce}
                category={{ name: category.name, fieldId: category.color ?? 'none', isPinned }}
                onRecolor={(fieldId) => void store.recolor(category, fieldId === 'none' ? null : fieldId)}
                reorder={reorder}
                sortedBy={sortedBy}
                onTogglePin={() => togglePin(target, isPinned, category.name, () => focusCategoryRow(readerCategoryHref(category.id), READER_HOME))}
                onRename={() => startRename(row, group)}
                onMarkAllRead={() => void library.markAllRead({ category: category.id }, category.name)}
                unread={row.count}
                settingsHref={`${SUBSCRIPTIONS_PAGE}?view=feeds&category=${category.id}`}
                onDelete={() => setDeleting(category)}
            />
        );
    }

    // Among the pins, a feed reorders there; under its category it has no order of its own.
    function feedMenu(feed: Subscription, row: ShellCategory, group: RowGroup) {
        const target: PinTarget = { type: 'feed', id: feed.id };
        const isPinned = feed.pinPosition !== null;

        return (
            <FeedRowMenu
                place="sidebar"
                feed={{ title: feed.title, siteUrl: feed.siteUrl, categoryId: feed.categoryId, isPinned }}
                destinations={destinations}
                reorder={group === 'pinned' ? pinMoves(target, row) : undefined}
                onTogglePin={() =>
                    togglePin(target, isPinned, feed.title, () =>
                        isPinned ? focusFeedRows([{ ...feed, pinPosition: null }]) : focusCategoryRow(row.href, READER_HOME))}
                onRename={() => startRename(row, group)}
                onMove={(categoryId) => fileFeed(feed, categoryId)}
                onMarkAllRead={() => void library.markAllRead({ feed: feed.feedId }, feed.title)}
                unread={row.count}
                settingsHref={`${SUBSCRIPTIONS_PAGE}?view=feeds&category=${feed.categoryId ?? UNCATEGORIZED}`}
                onUnsubscribe={() => setUnsubscribing(feed)}
            />
        );
    }

    // Reorder › on a pinned row: the whole pinned order is sent, as the server takes it.
    function pinMoves(target: PinTarget, row: ShellCategory) {
        const key = pinKey(target);
        const index = pinKeys.indexOf(key);
        const byKey = new Map(pins.map((pin) => [pinKey(pin), { type: pin.type, id: pin.id }]));
        const targets = (keys: string[]) => keys.flatMap((entry) => byKey.get(entry) ?? []);

        function onMove(move: CategoryMove | number) {
            const order = movedOrder(pinKeys, key, move);

            if (order === pinKeys) {
                announceStill(row.name, move);

                return;
            }

            void library.pins.reorder(targets(order));
            announceMove(row.name, order.indexOf(key) + 1, order.length);
        }

        return { onMove, first: index === 0, last: index === pinKeys.length - 1 };
    }

    function moveCategory(category: ReaderCategory, move: CategoryMove | number) {
        const among = new Set(unpinnedCategories.map((entry) => entry.id));
        const moved = store.move(category, move, among);

        if (!moved) {
            announceStill(category.name, move);

            return;
        }

        const shown = moved.filter((id) => among.has(id));

        announceMove(category.name, shown.indexOf(category.id) + 1, shown.length);
    }

    // A reorder shows itself (the row moves, and focus or the pointer goes with it), so it has no toast, which a run of
    // Alt presses would only stack; a screen reader hears where the row went. Moving it back is the undo.
    function announceMove(name: string, place: number, count: number) {
        feedback.announce(`${name} moved to place ${place} of ${count}.`);
    }

    // Alt+↑ on the first row (or ↓ on the last) goes nowhere; a screen reader hears why nothing changed.
    function announceStill(name: string, move: CategoryMove | number) {
        if (typeof move === 'string')
            feedback.announce(`${name} is already ${move === 'up' || move === 'top' ? 'first' : 'last'}.`);
    }

    // Under Most unread or A–Z the categories aren't the reader's to arrange; this says why, with the way back.
    const sortedBy = sort === 'yours' ? undefined : { label: SORTED_BY[sort], onSwitch: () => changeSort('yours') };

    // Alt+↑/↓ and drags, through the same moves as Reorder ›; a feed dropped on a category moves there, with Undo.
    const arrange: Arrange = {
        pinned: true,
        categories: sort === 'yours',
        // The touch tip goes once a row is picked up: by the drop, the rows are where they will stay.
        onPickUp: () => {
            if (!isTipDue)
                return false;

            markArrangeTipSeen();

            return true;
        },
        onMove: (row, group, to) => {
            markArrangeTipSeen();

            const category = readerCategory(row);
            const feed = category ? undefined : readerFeed(row);

            if (group === 'pinned' && (category || feed))
                pinMoves(category ? { type: 'category', id: category.id } : { type: 'feed', id: feed!.id }, row).onMove(to);
            else if (group === 'categories' && category)
                moveCategory(category, to);
        },
        onDropFeed: (row, onto) => {
            markArrangeTipSeen();

            const feed = readerFeed(row);
            const categoryId = onto.href === readerCategoryHref(UNCATEGORIZED) ? null : (readerCategory(onto)?.id ?? undefined);

            if (feed && categoryId !== undefined && feed.categoryId !== categoryId) {
                void library.subscriptions.move([feed], categoryId, focusFeedRows);
                // The category may be folded, so its row says where the feed went.
                showOnRow(onto.href, 'Filed', '', { id: feed.id, categoryId });
                focusFeedRows([{ ...feed, categoryId }]);
            }
        },
        onPin: (row, index) => {
            markArrangeTipSeen();

            const target = pinTargetOf(row);

            if (!target)
                return;

            focusCategoryRow(row.href, READER_HOME);
            // Its place among the pins is set once the pin is saved, and that move takes focus from the row: it goes back,
            // unless the reader has gone on to something else.
            void pinAt(target, row.name, index).then(() =>
                requestAnimationFrame(() => {
                    if (document.activeElement === document.body)
                        focusCategoryRow(row.href, READER_HOME);
                }));
        },
        onUnpin: (row) => {
            markArrangeTipSeen();

            const target = pinTargetOf(row);

            if (!target)
                return;

            void library.pins.unpin([target]);
            feedback.announce(`Unpinned ${row.name}.`);

            const feed = target.type === 'feed' ? readerFeed(row) : undefined;

            if (feed)
                focusFeedRows([{ ...feed, pinPosition: null }]);
            else
                focusCategoryRow(row.href, READER_HOME);
        },
    };

    // Move to category › from the menu: the feed's row leaves its place, so focus goes where it went (its row there, or
    // the category's when folded). A drop, a pin or an unpin by drag does the same: the dragged row had focus, and the
    // row it was is gone.
    function fileFeed(feed: Subscription, categoryId: string | null) {
        void library.subscriptions.move([feed], categoryId, focusFeedRows);
        focusFeedRows([{ ...feed, categoryId }]);
    }

    // After a move, or Undo or Dismiss on its toast: each feed's row where one is drawn (pinned, or under an unfolded
    // category), else its category's, so focus lands at once rather than waiting on a row that won't come.
    function focusFeedRows(moved: Subscription[]) {
        const categoryHrefs = moved.map((feed) => readerCategoryHref(feed.categoryId ?? UNCATEGORIZED));
        const drawn = moved.filter((feed, index) => feed.pinPosition !== null || expandedRef.current.has(categoryHrefs[index]));

        focusCategoryRow(...drawn.map((feed) => readerFeedHref(feed.feedId)), ...categoryHrefs, READER_HOME);
    }

    function pinTargetOf(row: ShellCategory): PinTarget | null {
        const category = readerCategory(row);
        const feed = category ? undefined : readerFeed(row);

        return category ? { type: 'category', id: category.id } : feed ? { type: 'feed', id: feed.id } : null;
    }

    // A row dragged into Pinned: pinned (after the last pin), then moved to the place it was dropped at, once the pin is
    // saved, since the server takes a reorder only of the pins it has. A feed already pinned (its copy under its category)
    // only moves. `index` counts the pins as drawn, its own pin included.
    async function pinAt(target: PinTarget, name: string, index: number) {
        const key = pinKey(target);
        const isPinned = pinKeys.includes(key);
        const order = orderWithPinAt(pinKeys, key, index);
        const afterPin = isPinned ? pinKeys : [...pinKeys, key];
        const byKey = new Map([...pins.map((pin): [string, PinTarget] => [pinKey(pin), { type: pin.type, id: pin.id }]), [key, target]]);

        if (!isPinned && !(await library.pins.pin([target])))
            return;

        if (order.some((entry, place) => entry !== afterPin[place]))
            void library.pins.reorder(order.flatMap((entry) => byKey.get(entry) ?? []));

        feedback.announce(`Pinned ${name} at place ${order.indexOf(key) + 1} of ${order.length}.`);
    }

    // The row changes group (Pinned or Categories), so focus follows it there; an unpinned feed without a row under an
    // open category goes to All items.
    // Said as a drag's pin and unpin are; a pin is said once it holds (Pinned may be full).
    // `focus`: where focus goes once the row has changed group (a feed unpinned goes to its row, or its category's).
    function togglePin(target: PinTarget, isPinned: boolean, name: string, focus: () => void) {
        if (isPinned) {
            void library.pins.unpin([target]);
            feedback.announce(`Unpinned ${name}.`);
        } else {
            void library.pins.pin([target]).then((isDone) => isDone && feedback.announce(`Pinned ${name}.`));
        }

        focus();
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
        // The next row on screen in its own group (the pins, or the categories in the sort), else the one before.
        const pinnedHrefs = new Set(rows.pinned.map((row) => row.href));
        const ownRows = rows.categories.filter((row) => !row.icon && !pinnedHrefs.has(row.href));
        const group = (deleting.pinPosition === null ? ownRows : rows.pinned).map((row) => row.href);
        const index = group.indexOf(href);
        const neighbor = group[index + 1] ?? group[index - 1];

        setDeleting(null);

        // Its page would show a category that no longer exists; home still lists its feeds' items.
        if (window.location.pathname === href)
            router.push(ACCOUNT_HOME);

        void store.remove([deleting]);
        focusCategoryRow(...(neighbor ? [neighbor] : []), ACCOUNT_HOME);
    }

    function newCategoryButton(variant: 'icon' | 'labelled') {
        return <NewCategoryButton variant={variant} expanded={isCreating} onClick={() => (isCreating ? cancelCreate() : setIsCreating(true))} />;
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
                    onDraftChange={setCreateDraft}
                    onCreate={create}
                    onCancel={cancelCreate}
                />
            )}
        </>
    );

    return (
        <ReaderLibraryContext value={library}>
            <ArrangeKitContext value={DRAG_KIT}>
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
                        action: newCategoryButton('icon'),
                        form,
                        notice: panelNotice(),
                        rowEditor: renameForm,
                        onRowRename: (row, group) => {
                            if (readerCategory(row) || readerFeed(row))
                                startRename(row, group);
                        },
                        hasItems: state.itemTotal > 0,
                        expanded,
                        onToggleExpanded: toggleExpanded,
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
                    onCancel={() => setDeleting(null)}
                />
                <UnsubscribeDialog
                    titles={unsubscribing ? [unsubscribing.title] : []}
                    onConfirm={confirmUnsubscribe}
                    onCancel={() => setUnsubscribing(null)}
                />
            </ArrangeKitContext>
        </ReaderLibraryContext>
    );
}

type ShellRowsSource = {
    state: ReaderCategoriesState;
    feeds: Subscription[];
    pinEntries: PinEntry[];
    sort: SidebarSort;
    isOnUncategorized: boolean;
};

// The sidebar's rows: the categories in the sort, each with its feeds (A–Z, or most unread first), and the pins.
function shellRows({ state, feeds, pinEntries, sort, isOnUncategorized }: ShellRowsSource) {
    // On Uncategorized's own page its row stays in the list even with no feeds, so the page is marked as the current
    // place instead of nothing.
    const shellState = state.uncategorized || !isOnUncategorized ? state : { ...state, uncategorized: { unread: 0 } };
    const feedUnread = new Map(state.feeds.map((count) => [count.feedId, count.unread]));
    const categoriesById = new Map(state.categories.map((category) => [category.id, category]));
    const feedsById = new Map(feeds.map((feed) => [feed.id, feed]));
    const feedsByCategory = new Map<string | null, ShellCategory[]>();

    // A feed wears its category's field, with its own unread count.
    function feedRow(feed: Subscription): ShellCategory {
        const field = fieldOrNone((feed.categoryId && categoriesById.get(feed.categoryId)?.color) || undefined);
        const count = feedUnread.get(feed.feedId) ?? 0;

        return { href: readerFeedHref(feed.feedId), name: feed.title, color: field.color, count, tile: feedInitial(feed.title) };
    }

    for (const { feed } of sortedFeeds(feeds.map((feed) => ({ feed, name: feed.title, unread: feedUnread.get(feed.feedId) ?? 0 })), sort)) {
        const rows = feedsByCategory.get(feed.categoryId);

        if (rows)
            rows.push(feedRow(feed));
        else
            feedsByCategory.set(feed.categoryId, [feedRow(feed)]);
    }

    const shownCategories = sortedRows(shellState.categories, sort);
    const categoryHrefs = new Map(shownCategories.map((category) => [readerCategoryHref(category.id), category.id]));
    const categories = readerShellCategories({ ...shellState, categories: shownCategories }).map((entry) => {
        const id = categoryHrefs.get(entry.href);

        return id ? { ...entry, feeds: feedsByCategory.get(id) ?? [] } : entry;
    });
    // A pinned category unfolds to its feeds, as it does among the categories.
    const pinned = pinnedOrder(pinEntries).flatMap((pin): ShellCategory[] => {
        const category = pin.type === 'category' ? categoriesById.get(pin.id) : undefined;
        const feed = pin.type === 'feed' ? feedsById.get(pin.id) : undefined;

        if (category) {
            const { color } = fieldOrNone(category.color ?? undefined);
            const ownFeeds = feedsByCategory.get(category.id) ?? [];

            return [{ href: readerCategoryHref(category.id), name: category.name, color, count: category.unread, feeds: ownFeeds }];
        }

        return feed ? [feedRow(feed)] : [];
    });

    return { categories, pinned, shownCategories };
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
            panel={{ heading: 'Feeds', notice: <CategoryRowsSkeleton /> }}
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
