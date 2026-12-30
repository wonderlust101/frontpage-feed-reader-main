import { describe, expect, test } from 'bun:test';
import type { ShellCategory, ShellView } from '../../../../src/components/app-shell/nav-entries';
import { buildResultGroups, type SearchResults, type SearchSource } from '../../../../src/components/app-shell/search/search-results';
import { READER_HOME, readerCategoryHref, SUBSCRIPTIONS_PAGE } from '../../../../src/lib/routes';
import { found } from '../../../helpers/reader';

const VIEWS: ShellView[] = [
    { href: READER_HOME, label: 'Front Page', icon: 'all-items' },
    { href: '/sign-up', label: 'Saved', icon: 'saved', preview: 'Keep articles for later.' },
];

const CATEGORIES: ShellCategory[] = [
    { href: readerCategoryHref('frontend'), name: 'Frontend', color: 'var(--color-field-coral)' },
    { href: readerCategoryHref('design'), name: 'Design', color: 'var(--color-field-sky)' },
];

const SOURCES: SearchSource[] = [
    { href: readerCategoryHref('frontend'), name: 'CSS-Tricks', detail: 'Frontend', categoryHref: '/category/frontend' },
    { href: readerCategoryHref('design'), name: 'CSS Weekly', detail: 'Design', categoryHref: '/category/design' },
    { href: readerCategoryHref('design'), name: 'Sidebar.io', detail: 'Design', categoryHref: '/category/design' },
];

function build(overrides: Partial<Parameters<typeof buildResultGroups>[0]> = {}) {
    return buildResultGroups({
        query: '',
        commands: [],
        views: VIEWS,
        categories: CATEGORIES,
        sources: SOURCES,
        searchResults: null,
        scopeHref: null,
        currentCategoryHref: null,
        ...overrides,
    });
}

function titles(groups: ReturnType<typeof buildResultGroups>) {
    return groups.map((group) => [group.label, group.options.map((option) => option.title)]);
}

describe('buildResultGroups', () => {
    test('commands lead under Actions, matched by label or keyword, and carry what they run, with a second line only when given', () => {
        const run = () => {};
        const commands = [{ label: 'Add Feed', icon: 'add-feed' as const, keywords: ['subscribe', 'rss'], run }];
        const current = { label: 'Layout for Photos: List', icon: 'layout-list' as const, detail: 'Current', run };

        expect(titles(build({ commands }))[0]).toEqual(['Actions', ['Add Feed']]);
        expect(titles(build({ commands, query: 'RSS' }))[0]).toEqual(['Actions', ['Add Feed']]);
        expect(titles(build({ commands, query: 'frontend' })).map(([label]) => label)).not.toContain('Actions');
        expect(build({ commands })[0]?.options[0]).toMatchObject({ run, detail: '', lead: { icon: 'add-feed' } });
        expect(build({ commands: [current] })[0]?.options[0]).toMatchObject({ detail: 'Current' });
    });

    test('before a query, lists every view and category to jump to, account-only views last, and no sources', () => {
        expect(titles(build())).toEqual([['Go To', ['Front Page', 'Frontend', 'Design', 'Saved']]]);
    });

    test('numbers options across groups, so each has its position in the whole list', () => {
        const groups = build({ query: 'd' });
        const indices = groups.flatMap((group) => group.options.map((option) => option.index));

        expect(titles(groups)).toEqual([
            ['Go To', ['Frontend', 'Design', 'Saved']],
            ['Feeds', ['Sidebar.io']],
        ]);
        expect(indices).toEqual([0, 1, 2, 3]);
    });

    test('matches ignoring case and surrounding spaces, and leaves out empty groups', () => {
        expect(titles(build({ query: '  CSS ' }))).toEqual([['Feeds', ['CSS-Tricks', 'CSS Weekly']]]);
    });

    test('finds a view by its keywords as well as its label', () => {
        const views: ShellView[] = [...VIEWS, { href: '/settings', label: 'Settings', icon: 'manage', keywords: ['subscriptions'] }];

        expect(titles(build({ views, query: 'subscr' }))).toEqual([['Go To', ['Settings']]]);
        expect(titles(build({ views, query: 'sett' }))).toEqual([['Go To', ['Settings']]]);
    });

    test('a view found by a keyword says which one; found by its name, it says nothing more', () => {
        const views: ShellView[] = [{ href: '/settings', label: 'Settings', icon: 'manage', detail: 'Your account', keywords: ['subscriptions'] }];

        expect(build({ views, query: 'subscr' })[0]?.options[0]?.detail).toBe('Your account · matches “subscriptions”');
        expect(build({ views, query: 'sett' })[0]?.options[0]?.detail).toBe('Your account');
    });

    test("a scope keeps only that category's sources", () => {
        expect(titles(build({ query: 'css', scopeHref: '/category/design' }))).toEqual([['Feeds', ['CSS Weekly']]]);
    });

    test("puts the current category's sources first, keeping the order within each part", () => {
        expect(titles(build({ query: 'css', currentCategoryHref: '/category/design' }))).toEqual([['Feeds', ['CSS Weekly', 'CSS-Tricks']]]);
    });

    test('a feed with a colour leads with its tile (its icon over its letter), one without with its letter', () => {
        const tiled: SearchSource = { ...found(SOURCES[0]), color: 'var(--color-field-coral)', iconUrl: '/api/icons/f-css' };
        const options = found(build({ query: 'css', sources: [tiled, found(SOURCES[1])] })[0]).options;

        expect(options.map((option) => option.lead)).toEqual([
            { tile: 'C', color: 'var(--color-field-coral)', iconUrl: '/api/icons/f-css' },
            { initial: 'C' },
        ]);
    });

    test('marks account-only views as locked', () => {
        const goTo = found(build({ query: 'saved' })[0]);

        expect(goTo.options[0]).toMatchObject({ title: 'Saved', detail: 'View · with an account', locked: true, lead: { icon: 'saved' } });
    });

    test("a search function's results replace the plain sources and add articles", () => {
        const searchResults: SearchResults = {
            articles: [{ href: '#a', title: 'Container queries', source: 'CSS-Tricks', time: '2h' }],
            sources: [found(SOURCES[2])],
        };

        const groups = build({ query: 'zzz', searchResults });

        expect(titles(groups)).toEqual([
            ['Articles', ['Container queries']],
            ['Feeds', ['Sidebar.io']],
        ]);
        expect(found(groups[0]).options[0]).toMatchObject({ detail: 'CSS-Tricks', aside: '2h', lead: { initial: 'C' } });
    });

    test('nothing matching gives no groups', () => {
        expect(build({ query: 'nothing like this' })).toEqual([]);
    });

    test("a view's own detail replaces 'View'; a locked preview keeps its account note", () => {
        const groups = build({ views: [{ href: SUBSCRIPTIONS_PAGE, label: 'Settings', icon: 'manage', detail: 'Page' }, ...VIEWS] });

        expect(groups[0]?.options.map((option) => option.detail)).toEqual(['Page', 'View', 'Category', 'Category', 'View · with an account']);
    });

    test('a category with an icon leads with it, not its dot', () => {
        const groups = build({ categories: [{ href: readerCategoryHref('none'), name: 'Uncategorized', color: 'x', icon: 'empty-inbox' }] });

        expect(groups[0]?.options.find((option) => option.title === 'Uncategorized')?.lead).toEqual({ icon: 'empty-inbox' });
    });
});

describe('buildResultGroups with Discover’s feeds', () => {
    test('they come last, after the reader’s own feeds, in the order given', () => {
        const discover = [{ href: '/discover?feed=css-weekly' as const, name: 'Zed CSS', detail: 'Design' }, { href: '/discover?feed=a' as const, name: 'A CSS', detail: 'Frontend' }];
        const groups = build({ query: 'css', discover });

        expect(titles(groups).slice(-2)).toEqual([['Feeds', ['CSS-Tricks', 'CSS Weekly']], ['On Discover', ['Zed CSS', 'A CSS']]]);
        expect(groups.at(-1)?.options.map((option) => option.index)).toEqual([2, 3]);
    });

    test('a view found by its name says no more, though a keyword of it matches too; found by a keyword, it says which', () => {
        const views: ShellView[] = [{ href: SUBSCRIPTIONS_PAGE, label: 'Subscriptions', icon: 'manage', keywords: ['subscribed feeds'] }];
        const detail = (query: string) => build({ query, views, categories: [], sources: [] })[0]?.options[0]?.detail;

        expect(detail('subscri')).toBe('View');
        expect(detail('feeds')).toBe('View · matches “subscribed feeds”');
    });
});
