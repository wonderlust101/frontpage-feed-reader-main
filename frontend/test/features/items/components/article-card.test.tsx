// ArticleCard: one article as a card, its picture, title link (stretched over the card), feed line, summary, then its read
// dot, time and menu at the foot; a text feed's band card says so.

import { withDom } from '../../../helpers/dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import type { ItemSummary } from '@frontpage/shared';
import type { Route } from 'next';
import { ArticleCard } from '../../../../src/features/items/components/article-card';
import type { ArticleTarget } from '../../../../src/features/items/components/article-row';
import { ItemPicture } from '../../../../src/components/ui/item-picture';
import { ReadDot } from '../../../../src/features/items/components/read-dot';
import type { RowTime } from '../../../../src/features/items/day-groups';

withDom();

const SORT_AT = '2026-12-04T15:15:00Z';
const TIME: RowTime = { label: '2h ago', dateTime: SORT_AT, full: 'December 4, 2026 at 8:15 AM' };
const READER_HREF = '/category/design/a1' as Route;
const STICKER = { feedId: 'f1', title: 'CSS-Tricks', iconUrl: null };

function item(overrides: Partial<ItemSummary> = {}): ItemSummary {
    return {
        id: 'a1',
        shortId: 'a1',
        feed: { id: 'f1', title: 'CSS-Tricks', slug: 'f1', iconUrl: null, categoryId: null, health: 'active', language: null },
        title: 'Styling scrollbars',
        url: 'https://css-tricks.com/styling-scrollbars',
        author: null,
        summary: 'A practical look at scrollbar-color and scrollbar-gutter.',
        imageUrl: null,
        publishedAt: SORT_AT,
        sortAt: SORT_AT,
        firstSeenAt: SORT_AT,
        hasFullContent: false,
        isLinkOnly: false,
        discussionUrl: null,
        isRead: false,
        ...overrides,
    };
}

function renderCard({
    overrides = {},
    variant = 'picture',
    onOpen,
    target = { kind: 'reader', href: READER_HREF },
}: { overrides?: Partial<ItemSummary>; variant?: 'picture' | 'band'; onOpen?: () => void; target?: ArticleTarget } = {}) {
    const article = item(overrides);

    return render(
        <ul>
            <ArticleCard
                item={article}
                time={TIME}
                target={target}
                hasOriginal
                onOpen={onOpen}
                variant={variant}
                status={<ReadDot isRead={article.isRead} />}
                actions={<button type="button">Actions</button>}
                picture={<ItemPicture src={null} seed={article.id} color={null} sticker={STICKER} ratio={variant === 'band' ? '9/2' : '3/2'} />}
            >
                <span>CSS-Tricks</span>
            </ArticleCard>
        </ul>,
    );
}

function partName(node: Element): string {
    if (node.matches('.read-dot'))
        return 'dot';

    if (node.matches('[data-state]'))
        return 'picture';

    if (node.matches('[data-byline]'))
        return 'feed';

    return { TIME: 'time', H3: 'title', P: 'summary', BUTTON: 'menu' }[node.tagName] ?? node.tagName;
}

describe('ArticleCard', () => {
    test('an item with nothing to read opens its site in a new tab, with the external-link icon', () => {
        const { container } = renderCard({ overrides: { title: 'New versions of CockroachDB', isLinkOnly: true }, target: { kind: 'site', href: 'https://www.cockroachlabs.com/blog/v26', site: 'cockroachlabs.com' } });
        const link = screen.getByRole('link', { name: 'Unread, New versions of CockroachDB (opens cockroachlabs.com in a new tab)' });

        expect(link.getAttribute('target')).toBe('_blank');
        expect(container.querySelector('h3 .whitespace-nowrap svg.lucide-external-link')).not.toBeNull();
    });

    // The layout change's scroll anchor, row focus and the reader's return focus all find an item by `article h3 a`.
    test('its title is the article\'s h3 link to the reader, named by the title alone', () => {
        const { container } = renderCard();
        const link = container.querySelector('article h3 a');

        expect(link?.getAttribute('href')).toBe(READER_HREF);
        expect(screen.getByRole('link', { name: 'Unread, Styling scrollbars' }) === link).toBe(true);
    });

    test('clicking the title calls onOpen', () => {
        const opened: string[] = [];

        renderCard({ onOpen: () => opened.push('open') });
        fireEvent.click(screen.getByRole('link', { name: 'Unread, Styling scrollbars' }));

        expect(opened).toEqual(['open']);
    });

    test('a read card\'s title says nothing more, and its dot is gone', () => {
        const { container } = renderCard({ overrides: { isRead: true } });

        expect(screen.getByRole('link', { name: 'Styling scrollbars' })).toBeDefined();
        expect(container.querySelector('.read-dot')?.hasAttribute('data-read')).toBe(true);
    });

    test('reads picture, title, feed line, summary, then the dot, time and menu at its foot', () => {
        const { container } = renderCard();
        const order = [...container.querySelectorAll('article [data-state], h3, [data-byline], p, .read-dot, time, button')].map(partName);

        expect(order).toEqual(['picture', 'title', 'feed', 'summary', 'dot', 'time', 'menu']);
        expect(container.querySelector('time')?.getAttribute('title')).toBe(TIME.full);
    });

    test('says whether it is a picture card or a band card', () => {
        const picture = renderCard().container.querySelector<HTMLElement>('article');
        const band = renderCard({ variant: 'band' }).container.querySelector<HTMLElement>('article');

        expect(picture?.dataset.variant).toBe('picture');
        expect(band?.dataset.variant).toBe('band');
    });

    test('the title and the summary say the language of the feed', () => {
        const { container } = renderCard({ overrides: { feed: { ...item().feed, language: 'fr' } } });

        expect(Array.from(container.querySelectorAll('[lang="fr"]:not([aria-hidden])'), (element) => element.textContent)).toEqual([item().title, item().summary]);
    });

    test('a summary that only repeats the title is left out', () => {
        const { container } = renderCard({ overrides: { summary: ' styling SCROLLBARS ' } });

        expect(container.querySelector('p')).toBeNull();
    });

    test('an article Show put in says New after its time', () => {
        const { container } = render(
            <ul>
                <ArticleCard item={item()} time={{ ...TIME, isNew: true }} target={{ kind: 'reader', href: READER_HREF }} hasOriginal variant="band" picture={null} />
            </ul>,
        );

        expect(container.querySelector('time')?.parentElement?.textContent).toBe(`${TIME.label} · New`);
    });

    test('with no feed line (a feed\'s own page) its box is empty', () => {
        const { container } = render(
            <ul>
                <ArticleCard item={item()} time={TIME} target={{ kind: 'reader', href: READER_HREF }} hasOriginal variant="band" picture={null} />
            </ul>,
        );

        expect(container.querySelector('[data-byline]')?.childNodes.length).toBe(0);
    });
});
