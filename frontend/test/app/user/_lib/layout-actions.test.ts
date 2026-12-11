// layoutChoices: a page's Layout in its ⋯ menu, "Same as <parent>" first, the page's own value checked, and every pick
// setting the page's own layout.

import { describe, expect, jest, test } from 'bun:test';
import { layoutChoices } from '../../../../src/app/user/_lib/layout-actions';

const PHOTOS = { name: 'Photos', layout: 'media' } as const;

const LONG_NAME = 'A Very Long Independent Photography Newsletter Name';

function checked(action: ReturnType<typeof layoutChoices>) {
    return action.items.filter((item) => item.current).map((item) => item.label);
}

describe('layoutChoices', () => {
    test('a feed page: "Same as Photos (Media)", then List, Media and Cards, under "Layout for" the page', () => {
        const action = layoutChoices({ layout: 'media', own: null, parent: PHOTOS }, 'Lens Notes', () => {});

        expect(action).toMatchObject({ kind: 'choices', label: 'Layout', sheetLabel: 'Layout for Lens Notes' });
        expect(action.items.map((item) => item.label)).toEqual(['Same as Photos (Media)', 'List', 'Media', 'Cards']);
    });

    test('All items has no "Same as", and its layout is checked', () => {
        const action = layoutChoices({ layout: 'cards', own: 'cards', parent: null }, 'All items', () => {});

        expect(action.items.map((item) => item.label)).toEqual(['List', 'Media', 'Cards']);
        expect(checked(action)).toEqual(['Cards']);
    });

    test('a page with no layout of its own has "Same as" checked; one with its own has that layout checked', () => {
        expect(checked(layoutChoices({ layout: 'media', own: null, parent: PHOTOS }, 'Lens Notes', () => {}))).toEqual(['Same as Photos (Media)']);
        expect(checked(layoutChoices({ layout: 'media', own: 'media', parent: PHOTOS }, 'Lens Notes', () => {}))).toEqual(['Media']);
    });

    test('every option says whether it is checked, so each reads as a radio', () => {
        const action = layoutChoices({ layout: 'list', own: 'list', parent: PHOTOS }, 'Lens Notes', () => {});

        expect(action.items.map((item) => item.current)).toEqual([false, true, false, false]);
    });

    test('picking Media while following Photos\' Media sets the page\'s own Media; "Same as" sets none', () => {
        const pick = jest.fn();
        const action = layoutChoices({ layout: 'media', own: null, parent: PHOTOS }, 'Lens Notes', pick);

        action.items[2]?.onSelect();
        action.items[0]?.onSelect();

        expect(pick.mock.calls).toEqual([['media'], [null]]);
    });

    test('a long page or parent name is kept whole, for the menu to wrap', () => {
        const action = layoutChoices({ layout: 'media', own: null, parent: { name: LONG_NAME, layout: 'media' } }, LONG_NAME, () => {});

        expect(action.sheetLabel).toBe(`Layout for ${LONG_NAME}`);
        expect(action.items[0]?.label).toBe(`Same as ${LONG_NAME} (Media)`);
    });

    test('the options and "Layout" itself carry the layout glyphs', () => {
        const action = layoutChoices({ layout: 'cards', own: 'cards', parent: PHOTOS }, 'Lens Notes', () => {});

        // "Layout" shows the page's layout, and "Same as" its parent's.
        expect(action.icon).toBe('layout-cards');
        expect(action.items.map((item) => item.icon)).toEqual(['layout-media', 'layout-list', 'layout-media', 'layout-cards']);
    });
});
