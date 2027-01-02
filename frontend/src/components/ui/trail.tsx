// The breadcrumb above a list page's title (or beside an article's Back): its start, then the category, then the feed.
// A crumb with an `href` is a link; a list page's own crumb has none. Long names are cut by CSS.

import type { Route } from 'next';
import Link from 'next/link';
import { HOME_NAME } from '@/lib/home-name';
import { FeedSticker } from './feed-sticker';
import { Icon, type IconName } from './icon';

interface TrailProps {
    home: Route;
    // What `home` is, where it isn't the front page.
    start?: { name: string; icon: IconName };
    // No `href` when the category is this page. A built-in entry (Uncategorized) brings its `icon`, drawn in place of the
    // field dot, as the sidebar draws it.
    category?: { name: string; color: string; href?: Route; icon?: IconName };
    feed?: { id: string; title: string; iconUrl?: string | null; href?: Route };
    // false inside a bar that is itself a labelled nav, so the page keeps one Breadcrumb landmark.
    landmark?: boolean;
    // A list page's trail on a phone: only the way up, "← <parent>", so the header doesn't spend two lines on it.
    parentOnlyOnPhone?: boolean;
}

const LINK = 'inline-flex min-h-6 max-w-full items-center gap-1.5 rounded-tag text-ink-2 hover:text-ink hover:underline pointer-coarse:relative pointer-coarse:before:absolute pointer-coarse:before:inset-x-0 pointer-coarse:before:-inset-y-2.5';
const LAST = 'inline-flex min-h-6 max-w-full items-center gap-1.5 text-ink';

const FRONT_PAGE = { name: HOME_NAME, icon: 'all-items' } as const;

export function Trail({ home, start = FRONT_PAGE, category, feed, landmark = true, parentOnlyOnPhone = false }: TrailProps) {
    const Wrapper = landmark ? 'nav' : 'div';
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
            <span dir="auto" className="truncate max-w-[22rem]" title={feed ? undefined : category?.name}>
                {category?.name}
            </span>
        </>
    );

    const feedLead = feed && (
        <>
            <FeedSticker feedId={feed.id} title={feed.title} size="crumb" iconUrl={feed.iconUrl} />
            <span dir="auto" className="truncate max-w-[22rem]" title={feed.title}>
                {feed.title}
            </span>
        </>
    );

    // The page one step up: a feed's category, or the start.
    const parent = feed && category?.href ? { href: category.href, lead: dot, name: category.name } : { href: home, lead: <Icon name={start.icon} size="inline" />, name: start.name };

    return (
        <Wrapper aria-label={landmark ? 'Breadcrumb' : undefined} className="min-w-0 text-ui">
            {parentOnlyOnPhone && (
                <Link href={parent.href} className={`${LINK} sm:hidden`}>
                    <Icon name="back" size="inline" />
                    {parent.lead}
                    <span dir="auto" className="truncate">{parent.name}</span>
                </Link>
            )}
            <ol className={`flex min-w-0 flex-wrap items-center gap-x-2 ${parentOnlyOnPhone ? 'max-sm:hidden' : ''}`}>
                <li>
                    <Link href={home} className={LINK}>
                        <Icon name={start.icon} size="inline" />
                        {start.name}
                    </Link>
                </li>
                {category && (
                    <>
                        <Separator />
                        <li className="min-w-0">
                            {category.href ? (
                                <Link href={category.href} className={LINK}>
                                    {dot}
                                    <span dir="auto" className="truncate max-w-[22rem]" title={category.name}>
                                        {category.name}
                                    </span>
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
                            {feed.href ? (
                                <Link href={feed.href} className={LINK}>
                                    {feedLead}
                                </Link>
                            ) : (
                                <span className={LAST}>{feedLead}</span>
                            )}
                        </li>
                    </>
                )}
            </ol>
        </Wrapper>
    );
}

function Separator() {
    return (
        <li aria-hidden="true" className="text-ink-2">
            /
        </li>
    );
}
