// layoutCommands: Ctrl K's layout actions for the open list page: the other layouts first, "Same as" on a page with its
// own, then the one showing, each setting that page's own layout.

import { afterEach, describe, expect, jest, test } from 'bun:test';
import { layoutCommands } from '../../../../src/app/user/_lib/layout-commands';

const PHOTOS = { kind: 'category', id: 'photos' } as const;
const FOLLOWS_ALL_ITEMS = { layout: 'list', own: null, parent: { name: 'All items', layout: 'list' } } as const;
const OWNS_MEDIA = { layout: 'media', own: 'media', parent: { name: 'All items', layout: 'list' } } as const;

afterEach(() => {
    document.body.replaceChildren();
    // Back to the page the test DOM opens on (register-dom), which other files' tests expect.
    history.replaceState(null, '', '/user');
});

describe('layoutCommands', () => {
    test('a following page: the other layouts, then the one showing, last, saying where it comes from', () => {
        const commands = layoutCommands(PHOTOS, 'Photos', FOLLOWS_ALL_ITEMS, async () => true);

        expect(commands.map(({ label, icon, detail }) => ({ label, icon, detail }))).toEqual([
            { label: 'Layout for Photos: Media', icon: 'layout-media', detail: undefined },
            { label: 'Layout for Photos: Cards', icon: 'layout-cards', detail: undefined },
            { label: 'Layout for Photos: List', icon: 'layout-list', detail: 'Current, from All items · Enter: keep List if All items changes' },
        ]);
    });

    test('a page with its own layout gets "Same as All items (List)" before its current one', () => {
        const commands = layoutCommands(PHOTOS, 'Photos', OWNS_MEDIA, async () => true);

        expect(commands.map(({ label, detail }) => [label, detail])).toEqual([
            ['Layout for Photos: List', undefined],
            ['Layout for Photos: Cards', undefined],
            ['Layout for Photos: Same as All items (List)', undefined],
            ['Layout for Photos: Media', 'Current'],
        ]);
    });

    test('running one sets the page\'s own layout; its toast hands focus to the page\'s heading', () => {
        const setPageLayout = jest.fn<(...args: unknown[]) => Promise<boolean>>(async () => true);

        history.replaceState(null, '', '/user/c/photos');
        document.body.innerHTML = '<main><h1 tabindex="-1">Photos</h1></main>';
        layoutCommands(PHOTOS, 'Photos', FOLLOWS_ALL_ITEMS, setPageLayout)[0]?.run();

        const [scope, layout, refocus] = setPageLayout.mock.calls[0] ?? [];

        expect([scope, layout]).toEqual([PHOTOS, 'media']);
        (refocus as () => void)();
        expect(document.activeElement?.textContent).toBe('Photos');
    });

    test('the current one keeps a followed layout, "Same as" goes back to following, and a page\'s own current does nothing', () => {
        const setPageLayout = jest.fn(async () => true);

        layoutCommands(PHOTOS, 'Photos', FOLLOWS_ALL_ITEMS, setPageLayout)[2]?.run();
        layoutCommands(PHOTOS, 'Photos', OWNS_MEDIA, setPageLayout)[2]?.run();
        layoutCommands(PHOTOS, 'Photos', OWNS_MEDIA, setPageLayout)[3]?.run();

        expect(setPageLayout.mock.calls.map((call) => (call as unknown[])[1])).toEqual(['list', null]);
    });
});
