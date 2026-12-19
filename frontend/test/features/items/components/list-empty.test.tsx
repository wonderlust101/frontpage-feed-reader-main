// ListEmpty: each kind's headline and actions, with its stickers kept out of the accessibility tree.

import '../../../helpers/navigation';
import { withDom } from '../../../helpers/dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { AddFeedButton, AddFeedContext, type AddFeedOptions } from '../../../../src/app/(app)/_components/add-feed';
import { ListEmpty } from '../../../../src/features/items/components/list-empty';

withDom();

describe('ListEmpty', () => {
    test('no feeds: a headline and Add feed, which opens the add-feed dialog', () => {
        const opened: (AddFeedOptions | undefined)[] = [];

        render(
            <AddFeedContext value={(options) => opened.push(options)}>
                <ListEmpty addFeed={<AddFeedButton />} pageColor="var(--color-field-coral)" kind="no-feeds" name="All items" />
            </AddFeedContext>,
        );
        fireEvent.click(screen.getByRole('button', { name: 'Add feed' }));

        expect(screen.getByRole('heading', { level: 2, name: 'Nothing to read yet' })).toBeTruthy();
        expect(opened).toEqual([{ categoryId: undefined }]);
    });

    test('an empty category names itself and offers both ways to fill it', () => {
        const opened: (AddFeedOptions | undefined)[] = [];

        render(
            <AddFeedContext value={(options) => opened.push(options)}>
                <ListEmpty addFeed={<AddFeedButton />} pageColor="var(--color-field-coral)" kind="empty-category" name="Design" />
            </AddFeedContext>,
        );
        fireEvent.click(screen.getByRole('button', { name: 'Add feed' }));

        expect(screen.getByRole('heading', { level: 2, name: 'No feeds in Design yet' })).toBeTruthy();
        expect(screen.getByRole('link', { name: 'Move feeds here' }).getAttribute('href')).toBe('/settings/subscriptions');
        expect(opened).toEqual([{ categoryId: undefined }]);
        // Add feed first, as Tab reaches it (on top when stacked on a phone).
        expect(screen.getByRole('button', { name: 'Add feed' }).compareDocumentPosition(screen.getByRole('link', { name: 'Move feeds here' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    test('Move feeds here opens Settings ready to move into a real category, and keeps the plain link for Uncategorized', () => {
        const { rerender } = render(<ListEmpty addFeed={<AddFeedButton />} pageColor="var(--color-field-coral)" kind="empty-category" name="Design" categoryId="design" />);

        expect(screen.getByRole('link', { name: 'Move feeds here' }).getAttribute('href')).toBe('/settings/subscriptions?view=feeds&into=design');
        rerender(<ListEmpty addFeed={<AddFeedButton />} pageColor="var(--color-field-coral)" kind="empty-category" name="Design" categoryId="design" hasUncategorized />);
        expect(screen.getByRole('link', { name: 'Move feeds here' }).getAttribute('href')).toBe('/settings/subscriptions?view=feeds&into=design&category=uncategorized');
        rerender(<ListEmpty addFeed={<AddFeedButton />} pageColor="var(--color-field-coral)" kind="empty-category" name="Uncategorized" hasUncategorized />);
        expect(screen.getByRole('link', { name: 'Move feeds here' }).getAttribute('href')).toBe('/settings/subscriptions');
    });

    test("all filed: Uncategorized's page says every feed is in a category, and offers nothing to do", () => {
        render(<ListEmpty addFeed={<AddFeedButton />} pageColor="var(--color-field-coral)" kind="all-filed" name="Uncategorized" />);

        expect(screen.getByRole('heading', { level: 2, name: "Everything's filed" })).toBeTruthy();
        expect(screen.getByText('Every feed is in a category.')).toBeTruthy();
        expect(screen.queryAllByRole('link')).toHaveLength(0);
        expect(screen.queryAllByRole('button')).toHaveLength(0);
    });

    test('waiting names the list, says how often we check, and offers nothing to do without a site', () => {
        render(<ListEmpty addFeed={<AddFeedButton />} pageColor="var(--color-field-coral)" kind="waiting" name="CSS-Tricks" />);

        expect(screen.getByRole('heading', { level: 2, name: 'No articles yet' })).toBeTruthy();
        expect(screen.getByText('No articles from CSS-Tricks yet. New feeds can take a few minutes; we check about every 15 minutes.')).toBeTruthy();
        expect(screen.queryAllByRole('link')).toHaveLength(0);
    });

    test("waiting offers the feed's website, in a new tab", () => {
        render(<ListEmpty addFeed={<AddFeedButton />} pageColor="var(--color-field-coral)" kind="waiting" name="CSS-Tricks" siteUrl="https://css-tricks.com" />);

        const link = screen.getByRole('link', { name: 'Open website (opens in new tab)' });

        expect(link.getAttribute('href')).toBe('https://css-tricks.com');
        expect(link.getAttribute('target')).toBe('_blank');
        expect(link.getAttribute('rel')).toBe('noopener noreferrer');
        expect(link.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    });

    test('a broken feed makes no promise and offers no second website link', () => {
        render(<ListEmpty addFeed={<AddFeedButton />} pageColor="var(--color-field-coral)" kind="waiting" name="CSS-Tricks" siteUrl="https://css-tricks.com" isBroken />);

        expect(screen.getByRole('heading', { level: 2, name: 'No articles yet' })).toBeTruthy();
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

    test('its stickers are drawn, but none is in the accessibility tree', () => {
        render(<ListEmpty addFeed={<AddFeedButton />} pageColor="var(--color-field-coral)" kind="no-feeds" name="All items" />);

        for (const label of ['Any website', 'Newsletters', 'New!'])
            expect(screen.getAllByText(label).every((sticker) => sticker.closest('[aria-hidden="true"]'))).toBe(true);

        expect(screen.queryByText('Saved for later')).toBeNull();
    });

    // Run-off decals never wear the page's colour, so none can pass for the category; Coral's circle turns Lilac.
    test("no decal wears the page's colour", () => {
        const { container } = render(<ListEmpty addFeed={<AddFeedButton />} pageColor="var(--color-field-coral)" kind="empty-category" name="Design" />);
        const fills = [...container.querySelectorAll<HTMLElement>('.sticker')].map((sticker) => sticker.style.getPropertyValue('--sticker-fill'));

        expect(fills).not.toContain('var(--color-field-coral)');
        expect(fills).toContain('var(--color-field-lilac)');
        expect(fills).not.toContain('var(--color-field-lemon)');
    });

    test('where you act, Add feed is the Lemon primary', () => {
        render(<ListEmpty addFeed={<AddFeedButton />} pageColor="var(--color-field-sky)" kind="no-feeds" name="All items" />);

        expect(screen.getByRole('button', { name: 'Add feed' }).className).toContain('bg-field-lemon');
    });

    test('a calm state shows its status pill and its one sticker on the peeled sheet, and no run-off', () => {
        const { container } = render(<ListEmpty addFeed={<AddFeedButton />} pageColor="var(--color-field-sky)" kind="caught-up" name="Design" />);

        expect(screen.getByText('All caught up').closest('[aria-hidden="true"]')).toBeTruthy();
        expect(screen.getByRole('heading', { level: 2, name: "You're all caught up" }).className).toContain('type-headline');
        expect(new Set([...container.querySelectorAll<HTMLElement>('.sticker')].map((sticker) => sticker.style.getPropertyValue('--sticker-fill')))).toEqual(new Set(['var(--color-field-tangerine)']));
        expect(container.querySelectorAll('.border-dashed').length).toBeGreaterThan(0);
    });
});
