'use client';

// More from the feed of the article on screen, in the margin and, where that is folded away, after the article. An article
// opened here takes this one's place, so Back still leads to Discover.

import type { GuestFeedSummary, ItemSummary } from '@frontpage/shared';
import Link from 'next/link';
import type { MouseEvent } from 'react';
import { Icon } from '@/components/ui/icon';
import { fieldOrNone } from '@/features/categories/fields';
import { findGuestCategory } from '@/features/categories/guest-categories';
import { TITLE_FOCUS, TITLE_LINK } from '@/features/items/components/article-row';
import { agoOf, readerDayOptions } from '@/features/items/day-groups';
import { useNow } from '@/lib/hooks/use-now';
import { discoverArticleHref } from '@/lib/routes';
import { isWebUrl, siteHost } from '@/lib/web-url';
import { isPlainClick } from '../../_lib/plain-click';
import { useReaderNavStore } from '../../_lib/reader-nav-store';
import { useReadActions } from '../../_lib/shared-library';

interface MoreFromProps {
    feed: GuestFeedSummary;
    stories: ItemSummary[];
    form: 'margin' | 'end';
}

const TITLE = `${TITLE_LINK} line-clamp-2`;

export function MoreFrom({ feed, stories, form }: MoreFromProps) {
    const heading = `More from ${feed.title}`;

    if (stories.length === 0)
        return null;

    return (
        // Both forms are in the page: the end one is named apart for a screen reader.
        <section aria-label={form === 'end' ? `${heading}, after the article` : heading} className={form === 'end' ? 'mt-10 @min-[55em]:hidden' : ''}>
            <h2 className="border-b-[3px] px-4 pb-2 font-display text-ui font-bold" style={{ borderBottomColor: fieldOrNone(findGuestCategory(feed.categoryId)?.preset).color }}>
                {heading}
            </h2>
            {/* The role is spelled out: Safari drops it from a list without bullets. */}
            <ul role="list">
                {stories.map((story) => <StoryRow key={story.id} story={story} feedSlug={feed.slug} />)}
            </ul>
        </section>
    );
}

function StoryRow({ story, feedSlug }: { story: ItemSummary; feedSlug: string }) {
    const now = useNow();
    const readerNav = useReaderNavStore();
    const { setRead } = useReadActions();
    // Nothing to read here: it opens its site, as a list's row does, which counts as reading it.
    const siteUrl = story.isLinkOnly && isWebUrl(story.url) ? story.url : null;

    function openSite(event: MouseEvent) {
        // A middle click opens the tab too, but fires auxclick, as a right click does.
        if (event.button <= 1)
            void setRead([story], true);
    }

    return (
        <li className={`relative border-b border-rule-soft px-4 pt-2.5 pb-3 transition-colors last:border-b-0 hover:bg-ground-2 ${TITLE_FOCUS}`}>
            <p className="mb-0.5 min-h-[1lh] text-meta text-muted">{now && <time dateTime={story.sortAt}>{agoOf(story.sortAt, now, readerDayOptions())}</time>}</p>
            <h3 dir="auto" className="font-display text-ui font-semibold wrap-break-word">
                {siteUrl ? (
                    <a href={siteUrl} target="_blank" rel="noopener noreferrer" onClick={openSite} onAuxClick={openSite} className={TITLE}>
                        {story.title}
                        <Icon name="open-original" size="inline" className="ml-1 inline align-[-0.125em]" />
                        <span className="sr-only"> (opens {siteHost(siteUrl)} in a new tab)</span>
                    </a>
                ) : (
                    <Link
                        href={discoverArticleHref(feedSlug, story.shortId)}
                        replace
                        onClick={(event) => isPlainClick(event) && readerNav.getState().setSteppedTo(story.shortId)}
                        className={TITLE}
                    >
                        {story.title}
                    </Link>
                )}
            </h3>
        </li>
    );
}
