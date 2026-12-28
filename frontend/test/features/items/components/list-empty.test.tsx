// ListEmpty: each kind's headline and actions, with its stickers kept out of the accessibility tree.

import '../../../helpers/navigation';
import { withDom } from '../../../helpers/dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, mock, test } from 'bun:test';
import { AddFeedButton, AddFeedContext, type AddFeedOptions } from '../../../../src/app/(app)/_components/add-feed';
import { readerCategoryHref } from '../../../../src/lib/routes';
import { ListEmpty } from '../../../../src/features/items/components/list-empty';

withDom();

describe('ListEmpty', () => {
    test('no feeds: a headline and Add feed, which opens the add-feed dialog', () => {
        const opened: (AddFeedOptions | undefined)[] = [];

        render(
            <AddFeedContext value={(options) => opened.push(options)}>
                <ListEmpty addFeed={<AddFeedButton />} pageColor="var(--color-field-coral)" kind="no-feeds" name="Front Page" />
            </AddFeedContext>,
        );
        fireEvent.click(screen.getByRole('button', { name: 'Add Feed' }));

        expect(screen.getByRole('heading', { level: 2, name: 'Nothing to Read Yet' })).toBeTruthy();
        expect(opened).toEqual([{ categoryId: undefined }]);
    });

    test('an empty category names itself and offers both ways to fill it', () => {
        const opened: (AddFeedOptions | undefined)[] = [];

        render(
            <AddFeedContext value={(options) => opened.push(options)}>
                <ListEmpty addFeed={<AddFeedButton />} pageColor="var(--color-field-coral)" kind="empty-category" name="Design" />
            </AddFeedContext>,
        );
        fireEvent.click(screen.getByRole('button', { name: 'Add Feed' }));

        expect(screen.getByRole('heading', { level: 2, name: 'No Feeds in Design Yet' })).toBeTruthy();
        expect(screen.getByRole('link', { name: 'Move Feeds Here' }).getAttribute('href')).toBe('/settings/subscriptions');
        expect(opened).toEqual([{ categoryId: undefined }]);
        // Add feed first, as Tab reaches it (on top when stacked on a phone).
        expect(screen.getByRole('button', { name: 'Add Feed' }).compareDocumentPosition(screen.getByRole('link', { name: 'Move Feeds Here' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    test('Move feeds here opens Settings ready to move into a real category, and keeps the plain link for Uncategorized', () => {
        const { rerender } = render(<ListEmpty addFeed={<AddFeedButton />} pageColor="var(--color-field-coral)" kind="empty-category" name="Design" categoryId="design" />);

        expect(screen.getByRole('link', { name: 'Move Feeds Here' }).getAttribute('href')).toBe('/settings/subscriptions?view=feeds&into=design');
        rerender(<ListEmpty addFeed={<AddFeedButton />} pageColor="var(--color-field-coral)" kind="empty-category" name="Design" categoryId="design" hasUncategorized />);
        expect(screen.getByRole('link', { name: 'Move Feeds Here' }).getAttribute('href')).toBe('/settings/subscriptions?view=feeds&into=design&category=uncategorized');
        rerender(<ListEmpty addFeed={<AddFeedButton />} pageColor="var(--color-field-coral)" kind="empty-category" name="Uncategorized" hasUncategorized />);
        expect(screen.getByRole('link', { name: 'Move Feeds Here' }).getAttribute('href')).toBe('/settings/subscriptions');
    });

    test("all filed: Uncategorized's page says every feed is in a category, and offers nothing to do", () => {
        render(<ListEmpty addFeed={<AddFeedButton />} pageColor="var(--color-field-coral)" kind="all-filed" name="Uncategorized" />);

        expect(screen.getByRole('heading', { level: 2, name: 'Everything’s Filed' })).toBeTruthy();
        expect(screen.getByText('Every feed has a home. Any you don’t sort will wait here.')).toBeTruthy();
        expect(screen.queryAllByRole('link')).toHaveLength(0);
        expect(screen.queryAllByRole('button')).toHaveLength(0);
    });

    test('waiting says how often we check, and offers nothing to do without a site', () => {
        render(<ListEmpty addFeed={<AddFeedButton />} pageColor="var(--color-field-coral)" kind="waiting" name="CSS-Tricks" />);

        expect(screen.getByRole('heading', { level: 2, name: 'No Articles Yet' })).toBeTruthy();
        expect(screen.getByText('New feeds can take a few minutes to settle in. We check about every 15 minutes.')).toBeTruthy();
        expect(screen.queryAllByRole('link')).toHaveLength(0);
    });

    test("waiting offers the feed's website, in a new tab", () => {
        render(<ListEmpty addFeed={<AddFeedButton />} pageColor="var(--color-field-coral)" kind="waiting" name="CSS-Tricks" siteUrl="https://css-tricks.com" />);

        const link = screen.getByRole('link', { name: 'Open css-tricks.com (opens in new tab)' });

        expect(link.getAttribute('href')).toBe('https://css-tricks.com');
        expect(link.getAttribute('target')).toBe('_blank');
        expect(link.getAttribute('rel')).toBe('noopener noreferrer');
        expect(link.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    });

    test('a broken feed makes no promise and offers no second website link', () => {
        render(<ListEmpty addFeed={<AddFeedButton />} pageColor="var(--color-field-coral)" kind="waiting" name="CSS-Tricks" siteUrl="https://css-tricks.com" isBroken />);

        expect(screen.getByRole('heading', { level: 2, name: 'No Articles Yet' })).toBeTruthy();
        expect(screen.getByText('Once this feed works again, its articles will show up here.')).toBeTruthy();
        expect(screen.queryByText(/15 minutes/)).toBeNull();
        expect(screen.queryAllByRole('link')).toHaveLength(0);
    });

    // The address comes from the feed, so it's untrusted: only http(s) becomes a link.
    test.each(['javascript:alert(1)', 'data:text/html,hi', '//evil.example', '', null])('no website link for %p', (siteUrl) => {
        render(<ListEmpty addFeed={<AddFeedButton />} pageColor="var(--color-field-coral)" kind="waiting" name="CSS-Tricks" siteUrl={siteUrl} />);

        expect(screen.queryAllByRole('link')).toHaveLength(0);
        expect(screen.queryAllByRole('button')).toHaveLength(0);
    });

    test('its stickers are out of the accessibility tree', () => {
        const { container } = render(<ListEmpty addFeed={<AddFeedButton />} pageColor="var(--color-field-coral)" kind="no-feeds" name="Front Page" />);
        const stickers = [...container.querySelectorAll('.sticker')];

        expect(stickers.length).toBeGreaterThan(0);
        expect(stickers.every((sticker) => sticker.closest('[aria-hidden="true"]') !== null)).toBe(true);
    });

    // So none can pass for the category.
    test("no sticker wears the page's colour", () => {
        const { container } = render(<ListEmpty addFeed={<AddFeedButton />} pageColor="var(--color-field-lilac)" kind="empty-category" name="Design" />);
        const fills = [...container.querySelectorAll<HTMLElement>('.sticker')].map((sticker) => sticker.style.getPropertyValue('--sticker-fill'));

        expect(fills).not.toContain('var(--color-field-lilac)');
        expect(fills).toContain('var(--color-field-rose)');
    });

    test('where you act, Add feed is the Lemon primary', () => {
        render(<ListEmpty addFeed={<AddFeedButton />} pageColor="var(--color-field-sky)" kind="no-feeds" name="Front Page" />);

        expect(screen.getByRole('button', { name: 'Add Feed' }).className).toContain('bg-field-lemon');
    });

    test('all read: names the list, leads to the next one with unread articles, and can show the read ones', () => {
        const onShowAll = mock(() => {});

        render(<ListEmpty pageColor="var(--color-field-sky)" kind="caught-up" name="Design" nextUp={{ name: 'News', href: readerCategoryHref('news'), unread: '6' }} onShowAll={onShowAll} />);

        expect(screen.getByRole('heading', { level: 2, name: 'Design Is All Read' })).toBeTruthy();
        expect(screen.getByText('Next up: News, with 6 unread.')).toBeTruthy();
        expect(screen.getByRole('link', { name: 'Read News' }).getAttribute('href')).toBe('/category/news');
        fireEvent.click(screen.getByRole('button', { name: 'Show Read Articles' }));
        expect(onShowAll).toHaveBeenCalledTimes(1);
    });

    test('with nothing unread anywhere, everything is read and there is nowhere to go next', () => {
        render(<ListEmpty pageColor="var(--color-field-sky)" kind="caught-up" name="Design" isEverythingRead />);

        expect(screen.getByRole('heading', { level: 2, name: 'You’ve Read Everything' })).toBeTruthy();
        expect(screen.queryAllByRole('link')).toHaveLength(0);
    });
});
