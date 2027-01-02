// What a Settings row's ⋯ menu does (recolor, reorder, pin, rename, move, mark as read, delete or unsubscribe), and the
// pin toggle the selection bar shares.

import { UNCATEGORIZED, type PageLayout, type PinTarget, type Subscription } from '@frontpage/shared';
import { markReadAction } from '@/components/app-shell/category-list/mark-read-action';
import { RowActions } from '@/components/ui/row-actions';
import { CategoryRowMenu } from '@/features/categories/components/category-row-menu';
import { UNCATEGORIZED_NAME, type CategoryMove, type ReaderCategory } from '@/features/categories/reader-categories';
import { pinAction, pinEntriesOf, type PinEntry } from '@/features/pins/pins';
import { FeedRowMenu } from '@/features/subscriptions/components/feed-row-menu';
import type { ScopeIds } from '@/features/items/items-query';
import type { ReaderLibrary } from '../../../_hooks/use-reader-library';
import { feedStatus } from '../../../_lib/feed-status';
import { layoutChoices } from '../../../_lib/layout-actions';
import type { ResolvedLayout } from '../../../_lib/resolve-layout';
import { BrokenFeedMenu } from '../_components/broken-feed-menu';
import { categoryKey, feedKey } from '../_lib/focus-library-row';
import { useSettingsStore } from '../_lib/settings-store';

interface ManagerRowActionsOptions {
    library: ReaderLibrary;
    // The rows show the reader's own order, all of it, so moving a category up or down means something.
    isInOrder: boolean;
    onMove: (feeds: Subscription[], categoryId: string | null) => void;
}

export function useManagerRowActions({ library, isInOrder, onMove }: ManagerRowActionsOptions) {
    const { categories, pins, destinations } = library;
    const { actions } = useSettingsStore().getState();
    const allCategories = categories.state.categories;

    // One button for any selection: Pin while some aren't pinned, Unpin once they all are.
    function togglePin(entries: PinEntry[]) {
        const targets: PinTarget[] = entries.map(({ type, id }) => ({ type, id }));

        if (pinAction(entries) === 'unpin') {
            void pins.unpin(targets);
        } else {
            void pins.pin(targets);
        }
    }

    // The page's Layout, inline in the row's ⋯; Undo and a failure's toast hand focus back to that ⋯.
    function layoutAction(scope: ScopeIds, resolved: ResolvedLayout, key: string) {
        const refocus = () => document.querySelector<HTMLElement>(`[data-row-key="${CSS.escape(key)}"] .row-menu-trigger`)?.focus();

        return layoutChoices(resolved, (layout: PageLayout | null) => void library.setPageLayout(scope, layout, refocus));
    }

    // null is Uncategorized: nothing of its own to change but its page's layout, and its feeds to mark read.
    function categoryMenu(category: ReaderCategory | null, layout: ResolvedLayout) {
        if (category === null) {
            const scope: ScopeIds = { kind: 'category', id: UNCATEGORIZED };

            return <RowActions label={`Actions for ${UNCATEGORIZED_NAME}`} groups={[[layoutAction(scope, layout, 'uncategorized')], [markReadAction(() => void library.markAllRead(scope, UNCATEGORIZED_NAME))]]} />;
        }

        const index = allCategories.findIndex((entry) => entry.id === category.id);
        const reorder = { onMove: (move: CategoryMove) => categories.move(category, move), first: index === 0, last: index === allCategories.length - 1 };

        return (
            <CategoryRowMenu
                announce={actions.announce}
                place="table"
                category={{ name: category.name, fieldId: category.color ?? 'none', isPinned: category.pinPosition !== null }}
                onRecolor={(fieldId) => void categories.recolor(category, fieldId === 'none' ? null : fieldId)}
                reorder={isInOrder ? reorder : undefined}
                onTogglePin={() => togglePin(pinEntriesOf([category], []))}
                onRename={() => actions.startRename(categoryKey(category.id))}
                layout={layoutAction({ kind: 'category', id: category.id }, layout, categoryKey(category.id))}
                onMarkAllRead={() => void library.markAllRead({ kind: 'category', id: category.id }, category.name)}
                onDelete={() => actions.confirm({ kind: 'delete', categories: [category] })}
            />
        );
    }

    // A broken feed's ⋯ leads with its fixes; a quiet one works, so it has none.
    function feedMenu(feed: Subscription, layout: ResolvedLayout) {
        const status = feedStatus(feed);
        const menu = {
            feed: { title: feed.title, siteUrl: feed.siteUrl, categoryId: feed.categoryId, isPinned: feed.pinPosition !== null },
            destinations,
            onTogglePin: () => togglePin(pinEntriesOf([], [feed])),
            onRename: () => actions.startRename(feedKey(feed.id)),
            layout: layoutAction({ kind: 'feed', id: feed.feedId }, layout, feedKey(feed.id)),
            onMove: (categoryId: string | null) => onMove([feed], categoryId),
            onMoveToNew: () => actions.createFor([feed]),
            onMarkAllRead: () => void library.markAllRead({ kind: 'feed', id: feed.feedId }, feed.title),
            onUnsubscribe: () => actions.confirm({ kind: 'unsubscribe', feeds: [feed] }),
        };

        return status && status.kind !== 'stale' ? <BrokenFeedMenu subscription={feed} status={status} {...menu} /> : <FeedRowMenu {...menu} />;
    }

    return { categoryMenu, feedMenu, togglePin };
}
