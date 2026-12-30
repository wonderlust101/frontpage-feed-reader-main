// One article's "⋯" menu, on a list row and in the reader: Mark as read or unread, a card's Go to feed and category, Open original
// (or Open article and Open discussion), Copy link. Each caller says what its toggle does (a row announces it, the reader offers Undo).

import type { ItemSummary } from '@frontpage/shared';
import type { Route } from 'next';
import { useEffect, useState, type ComponentProps } from 'react';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import { RowActions, type RowAction } from '@/components/ui/row-actions';
import { StatusPill } from '@/components/ui/status-pill';
import { isWebUrl, siteHost } from '@/lib/web-url';
import { useReadActions } from '../_lib/shared-library';

// `feedHref`, `categoryHref`: a card's feed and category, whose links in the card are the mouse's alone (G15); none where
// the card doesn't show them.
interface ArticleMenuProps {
    item: ItemSummary;
    // None: its feed isn't followed, so there is no mark to change.
    onToggleRead?: () => void;
    feedHref?: Route;
    categoryHref?: Route;
    // In place of the bare "⋯": the reader's bars show "⋯ More".
    trigger?: ComponentProps<typeof RowActions>['trigger'];
}

const COPIED_MS = 2000;

export function ArticleMenu({ item, onToggleRead, feedHref, categoryHref, trigger }: ArticleMenuProps) {
    const { setRead } = useReadActions();
    const toasts = useFeedbackActions();
    // A copied link shows a Copied pill over ⋯ for a moment instead of a toast: nothing to undo, so nothing to keep up.
    const [isCopied, setIsCopied] = useState(false);
    // Old rows may hold a javascript: or data: address from before ingest checked it.
    const href = isWebUrl(item.url) ? item.url : null;

    async function copyLink(link: string) {
        try {
            await navigator.clipboard.writeText(link);
            setIsCopied(true);
            toasts.announce('Link copied');
        } catch {
            toasts.show({ tone: 'error', lead: 'Couldn’t copy the link', message: 'Your browser wouldn’t let us copy it. Open the original and copy its address there.' });
        }
    }

    useEffect(() => {
        if (!isCopied)
            return;

        const timer = setTimeout(() => setIsCopied(false), COPIED_MS);

        return () => {
            clearTimeout(timer);
            // Left meanwhile, the page would show it again on return.
            setIsCopied(false);
        };
    }, [isCopied]);

    const toggle: RowAction[] = onToggleRead ? [{
        kind: 'item',
        key: 'read',
        label: item.isRead ? 'Mark as Unread' : 'Mark as Read',
        // The verb's own icon, as its siblings have one (the design system's Mark read and Mark unread), never the row's
        // state dot.
        icon: item.isRead ? 'mark-unread' : 'mark-read',
        onSelect: onToggleRead,
    }] : [];

    // A discussion elsewhere (Hacker News): the two ways out are named, each over its site, so they can be told apart.
    const discussion = isWebUrl(item.discussionUrl) ? item.discussionUrl : null;
    const open: RowAction[] = !href
        ? []
        : discussion
            ? [
                    { kind: 'link', key: 'open', icon: 'open-original', label: 'Open Article', site: siteHost(href) ?? undefined, href, external: true, onOpen: () => void setRead([item], true) },
                    { kind: 'link', key: 'discussion', icon: 'discussion', label: 'Open Discussion', site: siteHost(discussion) ?? undefined, href: discussion, external: true },
                ]
            : [{ kind: 'link', key: 'open', icon: 'open-original', label: 'Open Original', href, external: true, onOpen: () => void setRead([item], true) }];
    const original: RowAction[] = href ? [...open, { kind: 'item', key: 'copy', icon: 'copy-link', label: 'Copy Link', onSelect: () => void copyLink(href) }] : [];

    const goToFeed: RowAction[] = feedHref ? [{ kind: 'link', key: 'feed', icon: 'feed', label: 'Go to Feed', href: feedHref }] : [];
    const goToCategory: RowAction[] = categoryHref ? [{ kind: 'link', key: 'category', icon: 'categories', label: 'Go to Category', href: categoryHref }] : [];
    const groups = [toggle, [...goToFeed, ...goToCategory, ...original]].filter((group) => group.length > 0);

    if (groups.length === 0)
        return null;

    return (
        // ⋯ keeps its name and focus under the pill, which the pointer passes through.
        <span className="relative flex">
            <RowActions label={`Actions for ${item.title}`} sheetTitle={item.title} groups={groups} trigger={trigger} />
            {isCopied && (
                <StatusPill icon="mark-read" disc="var(--color-field-lemon)" className="absolute top-1/2 right-0 max-w-none! -translate-y-1/2 bg-workspace">
                    Copied
                </StatusPill>
            )}
        </span>
    );
}
