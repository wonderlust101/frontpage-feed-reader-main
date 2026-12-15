// SectionTiles: one link per section, named by the section alone and described by its line: Subscriptions' live status
// (feeds, categories, feeds needing attention) once the lists are in, else the section's description until it lands.

import '../../../../helpers/navigation';
import { withDom } from '../../../../helpers/dom';
import { render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import type { ReactNode } from 'react';
import { ReaderSession } from '../../../../../src/app/user/_components/reader-session';
import type { SettingsSection } from '../../../../../src/app/user/_lib/settings-sections';
import { SectionTiles } from '../../../../../src/app/user/settings/_components/section-tiles';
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
    { href: '/user/settings/subscriptions', label: 'Subscriptions', icon: 'feed', description: 'Feeds and categories', keywords: [] },
    { href: '/user/settings', label: 'Second', icon: 'manage', description: 'Something else', keywords: [] },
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
        expect(tiles[0]?.getAttribute('href')).toBe('/user/settings/subscriptions');
        expect(screen.getByRole('link', { name: 'Subscriptions' }) === tiles[0]).toBe(true);
        expect(document.getElementById(tiles[0]?.getAttribute('aria-describedby') ?? '')?.textContent).toBe('3 feeds · 2 categories');
        // Already in as the page arrives, so it arrives with the page rather than landing on its own.
        expect(document.querySelector('[data-lands]') === null).toBe(true);
    });

    test('as many tiles as sections, in order; one with no live status keeps its description', () => {
        renderTiles(SECTIONS);

        expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Subscriptions3 feeds · 2 categories', 'SecondSomething else']);
    });

    test('Subscriptions says how many feeds need attention', () => {
        const broken = { ...subscription('s-x', 'f-x', 'Broken', null), health: 'error' as const };

        renderTiles(SECTIONS.slice(0, 1), { ...LISTS, subscriptions: { subscriptions: [...SUBSCRIPTION_LIST.subscriptions, broken] } });

        expect(screen.getByRole('listitem').textContent).toBe('Subscriptions4 feeds · 2 categories · 1 feed needs attention');
    });

    test('with no feeds, Subscriptions says so rather than counting none', () => {
        renderTiles(SECTIONS.slice(0, 1), { ...LISTS, subscriptions: { subscriptions: [] } });

        expect(screen.getByRole('listitem').textContent).toBe('SubscriptionsNo feeds yet · 2 categories');
    });

    test('until the lists are in, Subscriptions keeps its description; the status then lands in its place', async () => {
        api.answer('GET', '/api/subscriptions', { held: true, body: SUBSCRIPTION_LIST });
        renderTiles(SECTIONS.slice(0, 1), { ...LISTS, subscriptions: null });

        expect(screen.getByRole('listitem').textContent).toBe('SubscriptionsFeeds and categories');

        api.release();

        await waitFor(() => expect(screen.getByRole('listitem').textContent).toBe('Subscriptions3 feeds · 2 categories'));
        expect(document.querySelector('[data-lands]')?.textContent).toBe('3 feeds · 2 categories');
    });
});
