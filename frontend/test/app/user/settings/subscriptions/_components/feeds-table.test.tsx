// FeedsTable: the Status column is wide enough for the whole health word, every row shares the header's columns, and
// the feed arrived at takes the selected tint without being selected.

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { FeedsTable } from '../../../../../../src/app/user/settings/subscriptions/_components/feeds-table';
import type { ManagerQuery } from '../../../../../../src/app/user/settings/subscriptions/_lib/manager-view';
import { SettingsStoreProvider, useSettingsActions } from '../../../../../../src/app/user/settings/subscriptions/_lib/settings-store';
import { withDom } from '../../../../../helpers/dom';
import { subscription } from '../../../../../helpers/reader';

withDom();

// Sized to the health word, so it grows with the reader's text size and with page text on wide screens.
const STATUS_TRACK = 'calc(11.5rem*var(--text-scale)*var(--type-wide))';
const QUERY: ManagerQuery = { view: 'feeds', feed: null, into: null, category: null, status: 'all', sort: 'name', direction: 'asc' };
const kit = {
    renameForm: () => null,
    categoryMenu: () => null,
    feedMenu: () => null,
    fieldColor: () => 'red',
    categoryName: () => 'News',
};

// Stands in for the manager's arrival and its end.
function Arrival() {
    const { setArrived } = useSettingsActions();

    return (
        <>
            <button type="button" onClick={() => setArrived('feed:s')}>Arrive</button>
            <button type="button" onClick={() => setArrived(null)}>Leave</button>
        </>
    );
}

function renderTable() {
    const rows = [{ ...subscription('s', 'f', 'Title', null), health: 'dead' as const }];

    return render(
        <SettingsStoreProvider>
            <Arrival />
            <FeedsTable
                rows={rows}
                query={QUERY}
                onSort={() => {}}
                kit={kit}
                destinations={[]}
                onMove={() => {}}
                selectAll={{ checked: false, mixed: false, onToggle: () => {} }}
            />
        </SettingsStoreProvider>,
    );
}

describe('FeedsTable', () => {
    test('the Status track fits the whole health word, at md and as the xl 4th track', () => {
        const classes = renderTable().container.querySelector('thead tr')!.className;

        expect(classes).toContain(`_minmax(0,1fr)_${STATUS_TRACK}_3rem]`);
        expect(classes).toContain(`_8rem_${STATUS_TRACK}_3rem]`);
        expect(classes).not.toContain('7rem');
        expect(classes).not.toContain('auto');
    });

    test('a row uses the header\'s columns, and its Status cell wraps', () => {
        const { container } = renderTable();
        const row = container.querySelector('tbody tr')!;

        expect(row.className).toContain(container.querySelector('thead tr')!.className.replace(' rule-b', ''));
        // The cell holding the health mark directly; the phone line nests its copy inside the name cell.
        expect(row.querySelector('td > span > svg')!.closest('td')!.className).not.toContain('whitespace-nowrap');
    });

    test('the arrived row takes the selected tint and says so, and loses both when the arrival ends', () => {
        const { container } = renderTable();
        const row = container.querySelector('tbody tr')!;

        fireEvent.click(screen.getByRole('button', { name: 'Arrive' }));
        expect(row.hasAttribute('data-arrived')).toBe(true);
        expect(row.className).toContain('bg-row-picked');
        expect(row.querySelector<HTMLInputElement>('input[type="checkbox"]')!.checked).toBe(false);

        fireEvent.click(screen.getByRole('button', { name: 'Leave' }));
        expect(row.hasAttribute('data-arrived')).toBe(false);
        expect(row.className).not.toContain('bg-row-picked');
    });
});
