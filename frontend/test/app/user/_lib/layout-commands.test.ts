// layoutCommands: Ctrl K's layout actions for the open list page, each setting that page's own layout.

import { describe, expect, jest, test } from 'bun:test';
import { layoutCommands } from '../../../../src/app/user/_lib/layout-commands';

const PHOTOS = { kind: 'category', id: 'photos' } as const;

describe('layoutCommands', () => {
    test('"Layout for Photos: List", ": Media" and ": Cards", each with its glyph', () => {
        const commands = layoutCommands(PHOTOS, 'Photos', async () => true);

        expect(commands.map(({ label, icon }) => ({ label, icon }))).toEqual([
            { label: 'Layout for Photos: List', icon: 'layout-list' },
            { label: 'Layout for Photos: Media', icon: 'layout-media' },
            { label: 'Layout for Photos: Cards', icon: 'layout-cards' },
        ]);
    });

    test('running one sets the page\'s own layout, with no focus to return to', () => {
        const setPageLayout = jest.fn();

        layoutCommands(PHOTOS, 'Photos', setPageLayout)[1]?.run();

        expect(setPageLayout.mock.calls).toEqual([[PHOTOS, 'media']]);
    });
});
