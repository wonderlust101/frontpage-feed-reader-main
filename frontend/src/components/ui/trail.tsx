// The breadcrumb above a list page's title: All items, then the category, then the feed. The last crumb is the page
// itself, so it is plain text. Long names are cut by CSS; the title below always shows the whole name.

import type { Route } from 'next';
import Link from 'next/link';
import { FeedSticker } from './feed-sticker';
import { Icon, type IconName } from './icon';

interface TrailProps {
    home: Route;
    // `href` only when a feed follows: otherwise the category is this page. A built-in entry (Uncategorized) brings its
    // `icon`, drawn in place of the field dot, as the sidebar draws it.
    category?: { name: string; color: string; href?: Route; icon?: IconName };
    feed?: { id: string; title: string; iconUrl?: string | null };
}

const LINK = 'inline-flex min-h-6 max-w-full items-center gap-1.5 rounded-tag text-ink-2 hover:text-ink hover:underline pointer-coarse:relative pointer-coarse:before:absolute pointer-coarse:before:inset-x-0 pointer-coarse:before:-inset-y-2.5';
const LAST = 'inline-flex min-h-6 max-w-full items-center gap-1.5 text-ink';

export function Trail({ home, category, feed }: TrailProps) {
    const dot =
        category &&
        (category.icon ? (
            <Icon name={category.icon} size="inline" />
        ) : (
            <span aria-hidden="true" className="field-dot fill-edge size-3 flex-none rounded-full" style={{ background: category.color }} />
        ));
    const categoryLead = (
        <>
            {dot}
            <span className="truncate max-w-[22rem]" title={feed ? undefined : category?.name}>
                {category?.name}
            </span>
        </>
    );

    return (
        <nav aria-label="Breadcrumb" className="min-w-0 text-ui">
            <ol className="flex min-w-0 flex-wrap items-center gap-x-2">
                <li>
                    <Link href={home} className={LINK}>
                        <Icon name="all-items" size="inline" />
                        All items
                    </Link>
                </li>
                {category && (
                    <>
                        <Separator />
                        <li className="min-w-0">
                            {feed && category.href ? (
                                <Link href={category.href} className={LINK}>
                                    {dot}
                                    <span className="truncate max-w-[22rem]">{category.name}</span>
                                </Link>
                            ) : (
                                <span className={LAST}>{categoryLead}</span>
                            )}
                        </li>
                    </>
                )}
                {feed && (
                    <>
                        <Separator />
                        <li className="min-w-0">
                            <span className={LAST}>
                                <FeedSticker feedId={feed.id} title={feed.title} size="crumb" iconUrl={feed.iconUrl} />
                                <span className="truncate max-w-[22rem]" title={feed.title}>
                                    {feed.title}
                                </span>
                            </span>
                        </li>
                    </>
                )}
            </ol>
        </nav>
    );
}

function Separator() {
    return (
        <li aria-hidden="true" className="text-ink-2">
            /
        </li>
    );
}
