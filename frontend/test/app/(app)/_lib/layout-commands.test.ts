// layoutCommands: Ctrl K's layout actions for the open list page: List, Media, Cards in the switcher's order (the one
// showing says so), then "Same as" on a page with its own, each setting that page's own layout.

import { afterEach, describe, expect, jest, test } from 'bun:test';
import { layoutCommands } from '../../../../src/app/(app)/_lib/layout-commands';

const PHOTOS = { kind: 'category', id: 'photos', slug: 'photos' } as const;
const FOLLOWS_ALL_ITEMS = { layout: 'list', own: null, parent: { name: 'Front Page', layout: 'list' } } as const;
const OWNS_MEDIA = { layout: 'media', own: 'media', parent: { name: 'Front Page', layout: 'list' } } as const;

afterEach(() => {
    document.body.replaceChildren();
    // Back to the page the test DOM opens on (register-dom), which other files' tests expect.
    history.replaceState(null, '', '/all');
});

describe('layoutCommands', () => {
    test('a following page: the switcher\'s order, the one showing saying where it comes from', () => {
        const commands = layoutCommands(PHOTOS, 'Photos', FOLLOWS_ALL_ITEMS, async () => true);

        expect(commands.map(({ label, icon, detail }) => ({ label, icon, detail }))).toEqual([
            { label: 'Layout for Photos: List', icon: 'layout-list', detail: 'Follows Front Page · Enter keeps List here' },
            { label: 'Layout for Photos: Media', icon: 'layout-media', detail: undefined },
            { label: 'Layout for Photos: Cards', icon: 'layout-cards', detail: undefined },
        ]);
    });

    test('a page with its own layout gets "Same as All Items (List)" after the three', () => {
        const commands = layoutCommands(PHOTOS, 'Photos', OWNS_MEDIA, async () => true);

        expect(commands.map(({ label, detail }) => [label, detail])).toEqual([
            ['Layout for Photos: List', undefined],
            ['Layout for Photos: Media', 'Current'],
            ['Layout for Photos: Cards', undefined],
            ['Layout for Photos: Same as Front Page (List)', undefined],
        ]);
    });

    test('running one sets the page\'s own layout; its toast hands focus to the page\'s heading', () => {
        const setPageLayout = jest.fn<(...args: unknown[]) => Promise<boolean>>(async () => true);

        history.replaceState(null, '', '/category/photos');
        document.body.innerHTML = '<main><h1 tabindex="-1">Photos</h1></main>';
        layoutCommands(PHOTOS, 'Photos', FOLLOWS_ALL_ITEMS, setPageLayout)[1]?.run();

        const [scope, layout, refocus] = setPageLayout.mock.calls[0] ?? [];

        expect([scope, layout]).toEqual([PHOTOS, 'media']);
        (refocus as () => void)();
        expect(document.activeElement?.textContent).toBe('Photos');
    });

    test('the current one keeps a followed layout, "Same as" goes back to following, and a page\'s own current does nothing', () => {
        const setPageLayout = jest.fn(async () => true);

        layoutCommands(PHOTOS, 'Photos', FOLLOWS_ALL_ITEMS, setPageLayout)[0]?.run();
        layoutCommands(PHOTOS, 'Photos', OWNS_MEDIA, setPageLayout)[3]?.run();
        layoutCommands(PHOTOS, 'Photos', OWNS_MEDIA, setPageLayout)[1]?.run();

        expect(setPageLayout.mock.calls.map((call) => (call as unknown[])[1])).toEqual(['list', null]);
    });

    test('Front Page\'s current one is picked while the reader has picked none, and does nothing after', () => {
        const setPageLayout = jest.fn(async () => true);
        const [unpicked, picked] = [null, 'list'].map((own) => layoutCommands({ kind: 'all' }, 'Front Page', { layout: 'list', own: own as 'list' | null, parent: null }, setPageLayout)[0]);

        expect([unpicked?.detail, picked?.detail]).toEqual(['Current', 'Current']);
        picked?.run();
        expect(setPageLayout).not.toHaveBeenCalled();
        unpicked?.run();
        expect(setPageLayout.mock.calls.map((call) => (call as unknown[])[1])).toEqual(['list']);
    });
});
