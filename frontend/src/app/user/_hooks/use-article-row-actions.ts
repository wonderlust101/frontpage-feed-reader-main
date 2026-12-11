'use client';

// What an article does in any layout (a List or Media row, a card): its link to the reader, whether it has a safe
// original, the click that tells the reader's Back where to return, and its menu's read toggle.

import type { ItemSummary } from '@frontpage/shared';
import type { MouseEvent } from 'react';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import type { ItemScope } from '@/features/items/items-query';
import { readerArticleHref, readerListHref } from '@/lib/routes';
import { isWebUrl } from '@/lib/web-url';
import { isPlainClick } from '../_lib/plain-click';
import { useReaderNavStore } from '../_lib/reader-nav-store';
import { useReadActions } from '../_lib/shared-library';

export function useArticleRowActions(item: ItemSummary, scope: ItemScope) {
    const readerNav = useReaderNavStore();
    const { setRead } = useReadActions();
    const toasts = useFeedbackActions();

    // The reader's Back goes back in history to this list (D7); a click that opens another tab leaves this one here.
    function onOpen(event: MouseEvent<HTMLAnchorElement>) {
        if (isPlainClick(event))
            readerNav.getState().setOpenedFrom({ href: readerListHref(scope), itemId: item.id });
    }

    // Focus goes back to "⋯", whose name doesn't change, so a screen reader hears the result instead.
    async function toggleRead() {
        const isRead = !item.isRead;

        if (await setRead([item], isRead))
            toasts.announce(`Marked as ${isRead ? 'read' : 'unread'}: ${item.title}`);
    }

    return {
        readerHref: readerArticleHref(scope, item.id),
        hasOriginal: isWebUrl(item.url),
        onOpen,
        onToggleRead: () => void toggleRead(),
    };
}
