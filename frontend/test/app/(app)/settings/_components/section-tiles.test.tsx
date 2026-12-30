// SectionTiles: one link per section, named by the section alone and described by its fixed description plus a reserved
// live line: Subscriptions' status (feeds, categories, feeds needing attention), empty until the lists are in.

import '../../../../helpers/navigation';
import { withDom } from '../../../../helpers/dom';
import { render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import type { ReactNode } from 'react';
import { ReaderSession } from '../../../../../src/app/(app)/_components/reader-session';
import type { SettingsSection } from '../../../../../src/app/(app)/_lib/settings-sections';
import { SectionTiles } from '../../../../../src/app/(app)/settings/_components/section-tiles';
import { FeedbackProvider } from '../../../../../src/components/feedback/feedback-store';
import { stubApi, type ApiStub } from '../../../../helpers/api';
import { CATEGORY_LIST, PREFERENCES, SharedLibrary, SUBSCRIPTION_LIST, subscription, type FixtureLists } from '../../../../helpers/reader';

withDom();

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
});

afterEach(() => {
    api.restore();
});

const SECTIONS: SettingsSection[] = [
    { href: '/settings/subscriptions', label: 'Subscriptions', icon: 'feed', description: 'Feeds and categories', keywords: [] },
    { href: '/settings', label: 'Second', icon: 'manage', description: 'Something else', keywords: [] },
];

const LISTS: FixtureLists = { categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES };

function renderTiles(sections: SettingsSection[], lists = LISTS) {
    function Session({ children }: { children: ReactNode }) {
        return (
            <ReaderSession lists={lists}>
                <FeedbackProvider>
                    <SharedLibrary>{children}</SharedLibrary>
                </FeedbackProvider>
            </ReaderSession>
        );
    }

    return render(<SectionTiles sections={sections} />, { wrapper: Session });
}

describe('SectionTiles', () => {
    test('each section is one link in the list, named by the section and described by its line', () => {
        renderTiles(SECTIONS.slice(0, 1));

        const tiles = within(screen.getByRole('list')).getAllByRole('link');

        expect(tiles.length).toBe(1);
        expect(tiles[0]?.getAttribute('href')).toBe('/settings/subscriptions');
        expect(screen.getByRole('link', { name: 'Subscriptions' }) === tiles[0]).toBe(true);

        const described = (tiles[0]?.getAttribute('aria-describedby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent);

        expect(described).toEqual(['Feeds and categories', '3 feeds\u00a0· 2 categories']);
        // Already in as the page arrives, so it arrives with the page rather than landing on its own.
        expect(document.querySelector('[data-lands]') === null).toBe(true);
    });

    test('as many tiles as sections, in order; one with no live status has an empty line', () => {
        renderTiles(SECTIONS);

        expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual(['SubscriptionsFeeds and categories3 feeds\u00a0· 2 categories', 'SecondSomething else']);
        expect(screen.getAllByRole('listitem').map((item) => item.querySelector('[data-tile-line]') !== null)).toEqual([true, true]);
    });

    test('the Account tile shows the status the page hands it, and asks nothing for it', () => {
        render(<SectionTiles sections={[{ href: '/settings/account', label: 'Account', icon: 'account', description: 'Name and password', keywords: [] }]} accountStatus="Email confirmed" />);

        expect(screen.getByRole('listitem').textContent).toBe('AccountName and passwordEmail confirmed');
        expect(api.requests).toHaveLength(0);
    });

    test('the live line holds two lines on a narrow tile, so a wrapped status never grows it; one line on a wide lone tile', () => {
        renderTiles(SECTIONS.slice(0, 1));

        const line = document.querySelector('[data-tile-line]');

        expect(line?.classList.contains('min-h-[2lh]')).toBe(true);
        expect(line?.classList.contains('@min-[36em]:min-h-lh')).toBe(true);
    });

    test('in a two-across grid the live line keeps two lines at every width', () => {
        renderTiles(SECTIONS);

        expect([...document.querySelectorAll('[data-tile-line]')].map((line) => line.classList.contains('@min-[36em]:min-h-lh'))).toEqual([false, false]);
    });

    test('Subscriptions says how many feeds need attention', () => {
        const broken = { ...subscription('s-x', 'f-x', 'Broken', null), health: 'error' as const, lastError: { code: 'not_a_feed' as const, message: 'Not a feed', upstreamStatus: null, retryable: false } };

        renderTiles(SECTIONS.slice(0, 1), { ...LISTS, subscriptions: { subscriptions: [...SUBSCRIPTION_LIST.subscriptions, broken] } });

        expect(screen.getByRole('listitem').textContent).toBe('SubscriptionsFeeds and categories4 feeds\u00a0· 2 categories\u00a0· 1 feed needs attention');

        // Its words are one run of text, so a narrow tile can wrap them.
        const attention = screen.getByText((_, element) => element?.classList.contains('text-error') === true && element.textContent === '1 feed needs attention');

        // The error mark in the error tone, as the Subscriptions page and the sidebar say it.
        expect(attention.classList.contains('text-error')).toBe(true);
        expect(attention.querySelector('svg') !== null).toBe(true);
    });

    test('with no feeds, Subscriptions says so rather than counting none', () => {
        renderTiles(SECTIONS.slice(0, 1), { ...LISTS, subscriptions: { subscriptions: [] } });

        expect(screen.getByRole('listitem').textContent).toBe('SubscriptionsFeeds and categoriesNo feeds yet\u00a0· 2 categories');
    });

    test('with nothing at all, one phrase rather than a phrase and a zero', () => {
        renderTiles(SECTIONS.slice(0, 1), { ...LISTS, subscriptions: { subscriptions: [] }, categories: { ...CATEGORY_LIST, categories: [] } });

        expect(screen.getByRole('listitem').textContent).toBe('SubscriptionsFeeds and categoriesNo feeds or categories yet');
    });

    test('until the lists are in, the live line is there but empty; the status then lands in it', async () => {
        api.answer('GET', '/api/subscriptions', { held: true, body: SUBSCRIPTION_LIST });
        renderTiles(SECTIONS.slice(0, 1), { ...LISTS, subscriptions: null });

        expect(screen.getByRole('listitem').textContent).toBe('SubscriptionsFeeds and categories');
        expect(document.querySelector('[data-tile-line]')?.textContent).toBe('');

        api.release();

        await waitFor(() => expect(document.querySelector('[data-tile-line]')?.textContent).toBe('3 feeds\u00a0· 2 categories'));
        expect(document.querySelector('[data-lands]')?.textContent).toBe('3 feeds\u00a0· 2 categories');
    });
});
