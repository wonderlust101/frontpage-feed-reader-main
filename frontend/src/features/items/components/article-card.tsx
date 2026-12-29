// One article as a card: its picture (`picture`), the title (the reader link, stretched over the card), any "No link to the
// original", the feed line (`children`), the category line (`category`), the summary, then `status`, time and `actions` at its foot.

import type { ComponentProps, ReactNode } from 'react';
import type { RowTime } from '../day-groups';
import { ArticleRowTitle, articleExcerpt, NoOriginalNote, ROW_ARTICLE, TITLE_FOCUS } from './article-row';
import { NewMark } from './new-mark';

interface ArticleCardProps extends ComponentProps<typeof ArticleRowTitle> {
    time: RowTime;
    hasOriginal: boolean;
    // A picture card, or a text feed's band card: a pattern band in place of the picture, and a longer summary.
    variant: 'picture' | 'band';
    picture: ReactNode;
    status?: ReactNode;
    actions?: ReactNode;
    category?: ReactNode;
    children?: ReactNode;
}

// A card is a cell of the ruled grid (components.css), so its ring is a List row's, drawn inside the cell while its title
// link has focus (its only link, G16). Focus scrolled into view clears the shell header and the sticky date heading
// (WCAG 2.4.11): a link or the menu by its ring, a title by the whole card.
export const CARD_ITEM = `article-row group relative rounded-control ${TITLE_FOCUS} [&_:is(a,button)]:scroll-mt-[calc(var(--shell-header-h)+var(--date-heading-h)+0.5rem)]`;
// The card's font is the summary's, so its 15em (E6) and the feed line's sticker follow it. Shared with the skeleton.
export const CARD_ARTICLE = `@container flex h-full flex-col gap-2 text-meta ${ROW_ARTICLE}`;
// Above the title's card-wide click area: only the feed's link, so a click anywhere else on the card opens the article.
// A failing feed's mark wraps under its name on a narrow card; a healthy one keeps its dot on the name's line.
export const CARD_FEED_LINE = 'flex min-w-0 items-start gap-2 empty:hidden has-[[data-health]]:flex-wrap';
// A picture card's summary shows only on a card at least 15em wide (E6).
export const PICTURE_SUMMARY = '@max-[15em]:hidden';
// As tall as the menu's trigger (RowActions: 2.75rem, 2rem at lg+ with a mouse), so a loading card's foot matches. The read
// dot sits at the card's edge: a narrow container would hang it in a row's padding.
export const CARD_FOOT = 'mt-auto flex min-h-11 items-center gap-2 lg:min-h-8 pointer-coarse:min-h-11 [&_.read-dot]:m-0';

// A title by the whole card's ring: the picture above it (the card's width, 100cqw, at its ratio) and the 0.5rem gap.
const TITLE_SCROLL_MARGIN = {
    picture: '[&_h3_a]:scroll-mt-[calc(var(--shell-header-h)+var(--date-heading-h)+1rem+100cqw*2/3)]',
    band: '[&_h3_a]:scroll-mt-[calc(var(--shell-header-h)+var(--date-heading-h)+1rem+100cqw*2/9)]',
};

const SUMMARY = { picture: `line-clamp-2 ${PICTURE_SUMMARY}`, band: 'line-clamp-5' };

export function ArticleCard({ item, time, target, hasOriginal, onOpen, variant, picture, status, actions, category, children }: ArticleCardProps) {
    const excerpt = articleExcerpt(item);

    return (
        <li className={CARD_ITEM}>
            <article tabIndex={-1} data-variant={variant} className={`${CARD_ARTICLE} ${TITLE_SCROLL_MARGIN[variant]}`}>
                {picture}
                {/* Never clamped (D6): a card grows to its title. */}
                <ArticleRowTitle item={item} target={target} onOpen={onOpen} />
                {!hasOriginal && <NoOriginalNote />}
                <div data-byline className={CARD_FEED_LINE}>
                    {children}
                </div>
                {category}
                {excerpt && (
                    <p dir="auto" lang={item.feed.language ?? undefined} className={`${SUMMARY[variant]} leading-[1.55] wrap-break-word text-ink-2`}>
                        {excerpt}
                    </p>
                )}
                <div className={CARD_FOOT}>
                    <span data-tour={item.isRead ? undefined : 'story-dot'} className="flex min-w-0 items-center gap-2">
                        {status}
                        <span className="min-w-0">
                            <time suppressHydrationWarning dateTime={time.dateTime} title={time.full} className="text-muted">
                                {time.label}
                            </time>
                            {time.isNew && <NewMark drops="card" />}
                        </span>
                    </span>
                    {/* Its glyph, not its box, ends at the card's edge, as the read dot starts at it: the box overhangs into the gap. */}
                    {actions && <span className="relative z-10 ms-auto -me-3 flex lg:-me-1.5 pointer-coarse:-me-3">{actions}</span>}
                </div>
            </article>
        </li>
    );
}
