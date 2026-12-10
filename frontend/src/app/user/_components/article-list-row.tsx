// One article in the list: its read dot (a mark), its menu (read or unread, open or copy the original) and the Postmark. Its inputs
// are plain strings and cached objects, so on the minute tick only the rows whose time label changed draw again.

import type { ItemSummary } from '@frontpage/shared';
import { memo } from 'react';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import { UNDO_WINDOW_MS } from '@/components/feedback/toast';
import { RowActions, type RowAction } from '@/components/ui/row-actions';
import { ArticleRow } from '@/features/items/components/article-row';
import { ReadDot } from '@/features/items/components/read-dot';
import type { ItemScope } from '@/features/items/items-query';
import { readerArticleHref, readerListHref } from '@/lib/routes';
import { isWebUrl } from '@/lib/web-url';
import { isPlainClick } from '../_lib/plain-click';
import { useReaderNavStore } from '../_lib/reader-nav-store';
import { useReadActions } from '../_lib/shared-library';
import { ArticleByline } from './article-byline';

interface ArticleListRowProps {
    item: ItemSummary;
    scope: ItemScope;
    timeLabel: string;
    dateTime: string;
    fullTime: string;
}

// Hidden by opacity like the Postmark (it stays in the Tab order): on the row's hover or keyboard focus, always on touch
// and while its menu is open.
const MENU_REVEAL =
    'opacity-0 transition-opacity group-hover/row:opacity-100 group-has-focus-visible/row:opacity-100 pointer-coarse:opacity-100 has-[:popover-open]:opacity-100 has-[[aria-expanded=true]]:opacity-100';

// memo: a measured redraw: the minute tick at 356 rows took 15 ms of script on the dev server without it, 11 with; AGENTS.md allows it for measured slowdowns.
export const ArticleListRow = memo(function ArticleListRow({ item, scope, timeLabel, dateTime, fullTime }: ArticleListRowProps) {
    const time = { label: timeLabel, dateTime, full: fullTime };
    const readerNav = useReaderNavStore();
    const { setRead } = useReadActions();
    const toasts = useFeedbackActions();
    // Old rows may hold a javascript: or data: address from before ingest checked it.
    const originalHref = isWebUrl(item.url) ? item.url : null;

    // Focus goes back to "⋯", whose name doesn't change, so a screen reader hears the result instead.
    async function toggleRead() {
        const isRead = !item.isRead;

        if (await setRead([item], isRead))
            toasts.announce(`Marked as ${isRead ? 'read' : 'unread'}: ${item.title}`);
    }

    function openOriginal(href: string) {
        window.open(href, '_blank', 'noopener,noreferrer');
        void setRead([item], true);
    }

    async function copyLink(href: string) {
        try {
            await navigator.clipboard.writeText(href);
            toasts.show({ tone: 'done', icon: 'copy-link', lead: 'Copied', message: 'The link to the original.', expiresAt: Date.now() + UNDO_WINDOW_MS });
        } catch {
            toasts.show({ tone: 'error', icon: 'copy-link', lead: "Couldn't copy", message: 'The browser kept the clipboard closed. Open the original and copy its address there.' });
        }
    }

    const toggle: RowAction = {
        kind: 'item',
        key: 'read',
        label: item.isRead ? 'Mark as unread' : 'Mark as read',
        // A verb, so no state mark beside it (the dot only ever shows state); an empty icon slot keeps its label in line.
        lead: <span aria-hidden="true" className="w-4 flex-none" />,
        onSelect: () => void toggleRead(),
    };
    const original: RowAction[] = originalHref
        ? [
                { kind: 'item', key: 'open', icon: 'open-original', label: 'Open original', onSelect: () => openOriginal(originalHref) },
                { kind: 'item', key: 'copy', icon: 'copy-link', label: 'Copy link', onSelect: () => void copyLink(originalHref) },
            ]
        : [];
    const groups = original.length > 0 ? [[toggle], original] : [[toggle]];

    return (
        <ArticleRow
            item={item}
            time={time}
            readerHref={readerArticleHref(scope, item.id)}
            originalHref={originalHref}
            // The reader's Back goes back in history to this list (D7); a click that opens another tab leaves this one here.
            onOpen={(event) => isPlainClick(event) && readerNav.getState().setOpenedFrom({ href: readerListHref(scope), itemId: item.id })}
            onOpenOriginal={() => void setRead([item], true)}
            status={<ReadDot isRead={item.isRead} />}
            actions={
                <span className={MENU_REVEAL}>
                    <RowActions label={`Actions for ${item.title}`} sheetTitle={item.title} groups={groups} />
                </span>
            }
        >
            <ArticleByline item={item} scope={scope} />
        </ArticleRow>
    );
});
