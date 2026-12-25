// AllItemsView: a category heading's box picks that category's feeds shown under it (a group of rows, as a heading's
// box does elsewhere), Uncategorized's too; picking categories themselves is the Categories view's.

import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { AllItemsView } from '../../../../../../src/app/(app)/settings/subscriptions/_components/all-items-view';
import type { RowKit } from '../../../../../../src/app/(app)/settings/subscriptions/_components/row-kit';
import { SettingsStoreProvider, useSettings, useSettingsActions } from '../../../../../../src/app/(app)/settings/subscriptions/_lib/settings-store';
import { withDom } from '../../../../../helpers/dom';
import { subscription } from '../../../../../helpers/reader';

withDom();

const KIT: RowKit = {
    renameForm: () => null,
    categoryMenu: () => null,
    feedMenu: () => null,
    fieldColor: () => 'red',
    categoryName: () => 'Uncategorized',
    unreadOf: () => 0,
    layoutOf: () => ({ layout: 'list', own: 'list', parent: null }),
    destinations: [],
};

const DESIGN = { id: 'design', slug: 'design', name: 'Design', color: null, position: 0, pinPosition: null, layout: null, unread: 0 };

// UX Collective is broken, so Design's heading says it needs attention.
const GROUPS = [
    { category: DESIGN, feeds: [subscription('s-css', 'f-css', 'CSS-Tricks', 'design'), { ...subscription('s-ux', 'f-ux', 'UX Collective', 'design'), health: 'error' as const, lastError: { code: 'not_a_feed' as const, message: 'Not a feed', upstreamStatus: null, retryable: false } }], feedCount: 2 },
    { category: null, feeds: [subscription('s-misc', 'f-misc', 'Misc', null)], feedCount: 1 },
];

// Select mode on, and what is picked, as the manager would show them.
function Harness() {
    const { setSelecting } = useSettingsActions();
    const selected = useSettings((state) => state.selected);

    return (
        <>
            <button type="button" onClick={() => setSelecting(true)}>Select</button>
            <output>{[...selected].sort().join(' ')}</output>
            <div data-selecting="true">
                <AllItemsView groups={GROUPS} kit={KIT} uncategorizedUnread={0} />
            </div>
        </>
    );
}

const picked = () => document.querySelector('output')?.textContent;

function renderView() {
    render(
        <SettingsStoreProvider>
            <Harness />
        </SettingsStoreProvider>,
    );
    act(() => screen.getByRole('button', { name: 'Select' }).click());
}

describe('AllItemsView', () => {
    test("a heading's box picks its feeds, and unpicks them once they all are", () => {
        renderView();

        const box = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Select all feeds in Design' });

        fireEvent.click(box);
        expect(picked()).toBe('feed:s-css feed:s-ux');
        expect(box.checked).toBe(true);
        fireEvent.click(box);
        expect(picked()).toBe('');
    });

    test('a heading with some of its feeds picked shows a mixed box', () => {
        renderView();
        fireEvent.click(screen.getByRole('checkbox', { name: 'Select CSS-Tricks' }));

        expect(screen.getByRole<HTMLInputElement>('checkbox', { name: 'Select all feeds in Design' }).indeterminate).toBe(true);
    });

    test('Uncategorized has a box for its feeds too', () => {
        renderView();
        fireEvent.click(screen.getByRole('checkbox', { name: 'Select all feeds in Uncategorized' }));

        expect(picked()).toBe('feed:s-misc');
    });

    test('a tap on a heading picks its feeds', () => {
        renderView();
        fireEvent.click(document.querySelector('[data-row-key="category:design"]')!);

        expect(picked()).toBe('feed:s-css feed:s-ux');
    });

    test("while selecting, a heading's attention line is words, not a way out of the view (a tap there picks the group)", () => {
        renderView();

        expect(screen.queryByRole('link', { name: /needs? attention/ })).toBeNull();
        expect(screen.getByText((_, element) => element?.classList.contains('text-error') === true && element.textContent === '1 feed needs attention') !== null).toBe(true);
    });
});
