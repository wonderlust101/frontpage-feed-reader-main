// The shell's one add-feed dialog: opening it, and what the sidebar shows once it has added feeds.

import { UNCATEGORIZED } from '@frontpage/shared';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import { failureMessage } from '@/lib/failure-message';
import { AddFeedDialog, loadAddFeedDialog, type AddFeedOptions, type OpenAddFeed } from '../_components/add-feed';
import type { AddedFeed } from '../_components/add-feed-dialog';
import { replaceFeed, type FeedReplace } from '../_lib/replace-feed';
import { useSidebarStore } from '../_lib/sidebar-store';
import type { ReaderLibrary } from './use-reader-library';

// Online, its file is most likely gone: the page is older than the last deploy.
const OLD_PAGE_MESSAGE = 'Refresh the page, then try again.';

// `key`: a new one on each open, so the dialog starts afresh.
interface AddFeedOpen extends AddFeedOptions {
    key: number;
}

export function useAddFeed(library: ReaderLibrary): { openAddFeed: OpenAddFeed; addFeedDialog: ReactNode } {
    const router = useRouter();
    const { actions } = useSidebarStore().getState();
    const toasts = useFeedbackActions();
    const [open, setOpen] = useState<AddFeedOpen | null>(null);

    const openAddFeed: OpenAddFeed = (options) => {
        loadAddFeedDialog().then(
            () => setOpen((last) => ({ key: (last?.key ?? 0) + 1, ...options })),
            () => toasts.fail({ status: 0, retryable: true }, {
                lead: 'Couldn’t open Add Feed',
                reason: navigator.onLine ? OLD_PAGE_MESSAGE : failureMessage({ status: 0, offline: true }, {}),
                retry: () => openAddFeed(options),
            }),
        );
    };

    // Feeds added in the dialog: their categories open and their rows say so for a moment (the dialog announced each). A
    // broken feed replaced goes now, so its toast's Undo is in reach outside the dialog.
    function showAdded(added: AddedFeed[], replace?: FeedReplace) {
        const [first, ...others] = added.map((feed) => feed.feedId);

        setOpen(null);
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

    const addFeedDialog = open && (
        <AddFeedDialog
            key={open.key}
            library={library}
            categoryId={open.categoryId}
            startAddress={open.address}
            replaces={open.replaces}
            onClosed={showAdded}
        />
    );

    return { openAddFeed, addFeedDialog };
}
