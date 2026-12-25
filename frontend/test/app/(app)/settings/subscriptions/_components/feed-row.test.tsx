// The feed and category rows: a feed's quiet line says where it lives and how it is (checked, or its problem and when
// it last worked); a category's says how many feeds and whether any need attention, with "2 feeds" leading to them.

import { withDom } from '../../../../../helpers/dom';
import '../../../../../helpers/navigation';
import { act, render, screen } from '@testing-library/react';
import type { Subscription } from '@frontpage/shared';
import { afterAll, beforeAll, describe, expect, setSystemTime, test } from 'bun:test';
import type { ReactNode } from 'react';
import { CategoryHeading, CategoryRow } from '../../../../../../src/app/(app)/settings/subscriptions/_components/category-rows';
import { FeedRow } from '../../../../../../src/app/(app)/settings/subscriptions/_components/feed-row';
import type { RowKit } from '../../../../../../src/app/(app)/settings/subscriptions/_components/row-kit';
import { SettingsStoreProvider } from '../../../../../../src/app/(app)/settings/subscriptions/_lib/settings-store';
import { CATEGORY_LIST, subscription } from '../../../../../helpers/reader';

withDom();

const KIT: RowKit = {
    renameForm: () => null,
    categoryMenu: () => <button type="button">Category actions</button>,
    feedMenu: () => <button type="button">Feed actions</button>,
    fieldColor: () => 'red',
    categoryName: () => 'Design',
    unreadOf: () => 0,
    layoutOf: () => ({ layout: 'list', own: 'list', parent: null }),
    destinations: [],
};

const LIST = { layout: 'list' as const, own: null, parent: { name: 'Design', layout: 'list' as const } };

// Local noon, so "checked 5 min ago" is still today in any zone, never "yesterday".
const NOW = new Date(2026, 11, 4, 12, 0, 0).getTime();

beforeAll(() => setSystemTime(NOW));
afterAll(() => setSystemTime());

const HEALTHY: Subscription = { ...subscription('s-css', 'f-css', 'CSS-Tricks', 'design'), siteUrl: 'https://www.css-tricks.com/', lastFetchedAt: new Date(NOW - 5 * 60_000).toISOString() };

const FAILING: Subscription = {
    ...HEALTHY,
    health: 'error',
    lastError: { code: 'http_5xx', message: 'm', upstreamStatus: 500, retryable: true },
    lastSuccessAt: new Date(NOW - 3 * 86_400_000).toISOString(),
};

const DESIGN = CATEGORY_LIST.categories[0]!;

function inList(children: ReactNode) {
    return render(
        <SettingsStoreProvider>
            <ul>{children}</ul>
        </SettingsStoreProvider>,
    );
}

function quietLine(): string {
    return document.querySelector('.lib-quiet')?.textContent ?? '';
}

describe('FeedRow', () => {
    test('a search marks what matched, and says why when nothing shown does', () => {
        const row = (search: string) => (
            <FeedRow feed={HEALTHY} unread={4} layout={LIST} isSelected={false} isArrived={false} isRenaming={false} color="red" tag={null} destinations={[]} search={search} kit={KIT} />
        );
        const marked = inList(row('tricks')).container;
        const byAddress = inList(row('.xml')).container;

        expect([...marked.querySelectorAll('mark')].map((mark) => mark.textContent)).toEqual(['Tricks', 'tricks']);
        expect(marked.querySelector('.lib-why')).toBeNull();
        expect(byAddress.querySelector('.lib-why')?.textContent).toBe('Matches its address');
    });

    test('a healthy feed: its site, then when it was checked', () => {
        inList(<FeedRow feed={HEALTHY} unread={4} layout={LIST} isSelected={false} isArrived={false} isRenaming={false} color="red" tag={null} destinations={[]} search="" kit={KIT} />);

        expect(quietLine()).toBe('css-tricks.comChecked 5 min ago');
        expect(screen.getByText('CSS-Tricks') !== null).toBe(true);
    });

    test('a feed checked under a minute ago says so mid-sentence, in lower case', () => {
        inList(<FeedRow feed={{ ...HEALTHY, lastFetchedAt: new Date().toISOString() }} unread={4} layout={LIST} isSelected={false} isArrived={false} isRenaming={false} color="red" tag={null} destinations={[]} search="" kit={KIT} />);

        expect(quietLine()).toBe('css-tricks.comChecked just now');
    });

    test('a failing feed: its problem in the pill\'s words, and when it last worked', () => {
        inList(<FeedRow feed={FAILING} unread={4} layout={LIST} isSelected={false} isArrived={false} isRenaming={false} color="red" tag={null} destinations={[]} search="" kit={KIT} />);

        expect(quietLine()).toContain('Trying again soon');
        expect(quietLine()).toContain('last worked 3 days ago');
    });

    test("a failing feed's problem says why on hover, in the problem box's words", () => {
        inList(<FeedRow feed={FAILING} unread={4} layout={LIST} isSelected={false} isArrived={false} isRenaming={false} color="red" tag={null} destinations={[]} search="" kit={KIT} />);

        expect(document.querySelector('.lib-health')?.getAttribute('title')).toBe('The site has a problem, so it couldn’t send its feed.');
    });

    test('a feed never fetched yet says so, not a broken time', () => {
        inList(<FeedRow feed={{ ...HEALTHY, lastFetchedAt: null }} unread={0} layout={LIST} isSelected={false} isArrived={false} isRenaming={false} color="red" tag={null} destinations={[]} search="" kit={KIT} />);

        expect(quietLine()).toContain('Not checked yet');
    });

    test('in Feeds, the quiet line starts with its category\'s tag, spaced from the site, its full name in a title', () => {
        inList(<FeedRow feed={HEALTHY} unread={4} layout={LIST} isSelected={false} isArrived={false} isRenaming={false} color="red" tag={{ name: 'Design', color: 'sky' }} destinations={[]} search="" kit={KIT} />);

        expect(quietLine().startsWith('Design css-tricks.com')).toBe(true);
        expect(screen.getByTitle('Design').classList.contains('lib-tag')).toBe(true);
    });

    // The kit is left out of the row's comparison, so what its menu shows travels as props.
    test('its ⋯ redraws when the categories it can move to change', () => {
        const kit = (names: string[]): RowKit => ({ ...KIT, feedMenu: () => <span data-testid="menu">{names.join(',')}</span> });
        const to = (names: string[]) => names.map((name) => ({ id: name, name, color: 'red' }));
        const row = (names: string[]) => (
            <SettingsStoreProvider>
                <ul>
                    <FeedRow feed={HEALTHY} unread={4} layout={LIST} isSelected={false} isArrived={false} isRenaming={false} color="red" tag={null} destinations={to(names)} search="" kit={kit(names)} />
                </ul>
            </SettingsStoreProvider>
        );
        const { rerender } = render(row(['Design']));

        act(() => rerender(row(['Design', 'Podcasts'])));
        expect(screen.getByTestId('menu').textContent).toBe('Design,Podcasts');
    });

    test('its ⋯ redraws when the parent its "Same as" names changes layout', () => {
        const kit: RowKit = { ...KIT, feedMenu: (_feed, layout) => <span data-testid="menu">{layout.parent?.layout}</span> };
        const own = (parent: 'list' | 'cards') => ({ layout: 'media' as const, own: 'media' as const, parent: { name: 'Design', layout: parent } });
        const row = (parent: 'list' | 'cards') => (
            <SettingsStoreProvider>
                <ul>
                    <FeedRow feed={HEALTHY} unread={4} layout={own(parent)} isSelected={false} isArrived={false} isRenaming={false} color="red" tag={null} destinations={[]} search="" kit={kit} />
                </ul>
            </SettingsStoreProvider>
        );
        const { rerender } = render(row('list'));

        act(() => rerender(row('cards')));
        expect(screen.getByTestId('menu').textContent).toBe('cards');
    });
});

describe('CategoryHeading', () => {
    test('its tape, how many feeds, and how many need attention', () => {
        inList(<CategoryHeading category={DESIGN} feedCount={2} attention={{ count: 1, needsReader: true }} unread={3} layout={LIST} feedKeys={[]} pickedCount={0} search="" kit={KIT} />);

        expect(screen.getByText('Design').classList.contains('lib-tape')).toBe(true);
        expect(screen.getByText('2 feeds') !== null).toBe(true);
        expect(screen.getByRole('link', { name: '1 feed needs attention' }).getAttribute('href')).toBe('/settings/subscriptions?view=feeds&status=attention&category=design');
    });
});

describe('CategoryRow', () => {
    test('a category of many feeds names three, then how many more', () => {
        const feeds = ['A', 'B', 'C', 'D', 'E'].map((title) => ({ ...HEALTHY, id: title, title }));

        inList(<CategoryRow category={DESIGN} feeds={feeds} attention={{ count: 0, needsReader: false }} layout={LIST} isSelected={false} search="" kit={KIT} feedsHref={() => '/settings/subscriptions'} />);

        expect(quietLine()).toContain('A, B, C and 2 more');
    });

    test('"2 feeds" leads to the Feeds view filtered to it; the names follow', () => {
        inList(
            <CategoryRow
                category={DESIGN}
                feeds={[HEALTHY, { ...HEALTHY, id: 's-ux', title: 'UX Collective' }]}
                attention={{ count: 0, needsReader: false }}
                layout={LIST}
                isSelected={false}
                search=""
                kit={KIT}
                feedsHref={(id) => `/settings/subscriptions?view=feeds&category=${id}`}
            />,
        );

        expect(screen.getByRole('link', { name: '2 feeds in Design' }).getAttribute('href')).toBe('/settings/subscriptions?view=feeds&category=design');
        expect(quietLine()).toContain('CSS-Tricks, UX Collective');
    });
});
