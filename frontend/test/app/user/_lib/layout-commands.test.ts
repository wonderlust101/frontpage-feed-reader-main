// layoutCommands: Ctrl K's layout actions for the open list page, each setting that page's own layout.

import { afterEach, describe, expect, jest, test } from 'bun:test';
import { layoutCommands } from '../../../../src/app/user/_lib/layout-commands';

const PHOTOS = { kind: 'category', id: 'photos' } as const;

afterEach(() => {
    document.body.replaceChildren();
    // Back to the page the test DOM opens on (register-dom), which other files' tests expect.
    history.replaceState(null, '', '/user');
});

describe('layoutCommands', () => {
    test('"Layout for Photos: List", ": Media" and ": Cards", each with its glyph', () => {
        const commands = layoutCommands(PHOTOS, 'Photos', async () => true);

        expect(commands.map(({ label, icon }) => ({ label, icon }))).toEqual([
            { label: 'Layout for Photos: List', icon: 'layout-list' },
            { label: 'Layout for Photos: Media', icon: 'layout-media' },
            { label: 'Layout for Photos: Cards', icon: 'layout-cards' },
        ]);
    });

    test('running one sets the page\'s own layout; its toast hands focus to the page\'s heading', () => {
        const setPageLayout = jest.fn<(...args: unknown[]) => Promise<boolean>>(async () => true);

        history.replaceState(null, '', '/user/c/photos');
        document.body.innerHTML = '<main><h1 tabindex="-1">Photos</h1></main>';
        layoutCommands(PHOTOS, 'Photos', setPageLayout)[1]?.run();

        const [scope, layout, refocus] = setPageLayout.mock.calls[0] ?? [];

        expect([scope, layout]).toEqual([PHOTOS, 'media']);
        (refocus as () => void)();
        expect(document.activeElement?.textContent).toBe('Photos');
    });
});
