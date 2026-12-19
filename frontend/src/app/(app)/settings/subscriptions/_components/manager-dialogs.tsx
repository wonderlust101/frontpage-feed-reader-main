// Settings' two confirmations, Delete and Unsubscribe, for a row's menu or a selection.

import type { RefObject } from 'react';
import { DeleteCategoriesDialog } from '@/features/categories/components/delete-categories-dialog';
import { UnsubscribeDialog } from '@/features/subscriptions/components/unsubscribe-dialog';
import type { ReaderLibrary } from '../../../_hooks/use-reader-library';
import { categoryKey, feedKey } from '../_lib/focus-library-row';
import { useSettings, useSettingsStore } from '../_lib/settings-store';

// `counts`: feeds per category, for the delete dialog's line about where they go.
interface ManagerDialogsProps {
    headingRef: RefObject<HTMLHeadingElement | null>;
    library: ReaderLibrary;
    counts: Map<string | null, number>;
}

export function ManagerDialogs({ headingRef, library, counts }: ManagerDialogsProps) {
    const { categories, subscriptions } = library;
    const { actions } = useSettingsStore().getState();
    const confirming = useSettings((state) => state.confirming);

    // The rows go at once, so focus moves to the page's heading rather than being lost with them. They leave the
    // selection only once the server agrees: a refusal (or a row deleted in another tab) brings them back selected.
    function confirm() {
        if (!confirming)
            return;

        const gone = new Set(confirming.kind === 'delete' ? confirming.categories.map((category) => categoryKey(category.id)) : confirming.feeds.map((feed) => feedKey(feed.id)));
        const done = confirming.kind === 'delete' ? categories.remove(confirming.categories) : subscriptions.unsubscribe(confirming.feeds);

        void done.then((isDone) => {
            if (isDone)
                actions.dropGone(gone);
        });

        actions.confirm(null);
        requestAnimationFrame(() => headingRef.current?.focus());
    }

    const deletingCategories = confirming?.kind === 'delete' ? confirming.categories : [];

    return (
        <>
            <DeleteCategoriesDialog
                names={deletingCategories.map((category) => category.name)}
                feedCount={deletingCategories.reduce((total, category) => total + (counts.get(category.id) ?? 0), 0)}
                onConfirm={confirm}
                onCancel={() => actions.confirm(null)}
            />
            <UnsubscribeDialog titles={confirming?.kind === 'unsubscribe' ? confirming.feeds.map((feed) => feed.title) : []} onConfirm={confirm} onCancel={() => actions.confirm(null)} />
        </>
    );
}
