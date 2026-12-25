// layoutChoices: a page's Layout in its ⋯ menu, inline: List, Media and Cards with the one showing checked ("from <parent>"
// while it follows), and "Same as <parent>" last on a page with its own layout. Every pick sets the page's own layout.

import { describe, expect, jest, test } from 'bun:test';
import { layoutChoices } from '../../../../src/app/(app)/_lib/layout-actions';

const PHOTOS = { name: 'Photos', layout: 'media' } as const;

const LONG_NAME = 'A Very Long Independent Photography Newsletter Name';

function checked(action: ReturnType<typeof layoutChoices>) {
    return action.items.filter((item) => item.current).map((item) => item.label);
}

describe('layoutChoices', () => {
    test('a feed page that follows Photos: List, Media and Cards under "Layout", Media checked "from Photos", no "Same as"', () => {
        const action = layoutChoices({ layout: 'media', own: null, parent: PHOTOS }, () => {});

        expect(action).toMatchObject({ kind: 'choices', label: 'Layout' });
        expect(action.items.map((item) => item.label)).toEqual(['List', 'Media', 'Cards']);
        expect(checked(action)).toEqual(['Media']);
        expect(action.items.map((item) => item.hint)).toEqual([undefined, 'from Photos', undefined]);
    });

    test('a page with its own layout has it checked, with no "from", and "Same as Photos (Media)" last', () => {
        const action = layoutChoices({ layout: 'list', own: 'list', parent: PHOTOS }, () => {});

        expect(action.items.map((item) => item.label)).toEqual(['List', 'Media', 'Cards', 'Same as Photos (Media)']);
        expect(checked(action)).toEqual(['List']);
        expect(action.items.every((item) => item.hint === undefined)).toBe(true);
    });

    test('All Items has no "Same as", and its layout is checked', () => {
        const action = layoutChoices({ layout: 'cards', own: 'cards', parent: null }, () => {});

        expect(action.items.map((item) => item.label)).toEqual(['List', 'Media', 'Cards']);
        expect(checked(action)).toEqual(['Cards']);
    });

    test('every option says whether it is checked, so each reads as a radio', () => {
        const action = layoutChoices({ layout: 'list', own: 'list', parent: PHOTOS }, () => {});

        expect(action.items.map((item) => item.current)).toEqual([true, false, false, false]);
    });

    test('picking the Media a page follows keeps it as the page\'s own; "Same as" sets none', () => {
        const pick = jest.fn();

        layoutChoices({ layout: 'media', own: null, parent: PHOTOS }, pick).items[1]?.onSelect();
        layoutChoices({ layout: 'list', own: 'list', parent: PHOTOS }, pick).items[3]?.onSelect();

        expect(pick.mock.calls).toEqual([['media'], [null]]);
    });

    test('a long page or parent name is kept whole, for the menu to wrap', () => {
        const parent = { name: LONG_NAME, layout: 'media' } as const;

        expect(layoutChoices({ layout: 'media', own: null, parent }, () => {}).items[1]?.hint).toBe(`from ${LONG_NAME}`);
        expect(layoutChoices({ layout: 'list', own: 'list', parent }, () => {}).items[3]?.label).toBe(`Same as ${LONG_NAME} (Media)`);
    });

    test('the options and "Layout" itself carry the layout glyphs', () => {
        const action = layoutChoices({ layout: 'cards', own: 'cards', parent: PHOTOS }, () => {});

        // "Layout" shows the page's layout, and "Same as" its parent's.
        expect(action.icon).toBe('layout-cards');
        expect(action.items.map((item) => item.icon)).toEqual(['layout-list', 'layout-media', 'layout-cards', 'layout-media']);
    });
});
