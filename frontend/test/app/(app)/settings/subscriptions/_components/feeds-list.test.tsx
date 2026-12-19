// FeedsList: the feed arrived at takes the selected tint without being selected, and loses it when the arrival ends.

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { FeedsList } from '../../../../../../src/app/(app)/settings/subscriptions/_components/feeds-list';
import type { RowKit } from '../../../../../../src/app/(app)/settings/subscriptions/_components/row-kit';
import { SettingsStoreProvider, useSettingsActions } from '../../../../../../src/app/(app)/settings/subscriptions/_lib/settings-store';
import { withDom } from '../../../../../helpers/dom';
import { subscription } from '../../../../../helpers/reader';

withDom();

const KIT: RowKit = {
    renameForm: () => null,
    categoryMenu: () => null,
    feedMenu: () => null,
    fieldColor: () => 'red',
    categoryName: () => 'News',
    unreadOf: () => 0,
    layoutOf: () => ({ layout: 'list', own: 'list', parent: null }),
    destinations: [],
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

describe('FeedsList', () => {
    test('the arrived row takes the selected tint and says so, and loses both when the arrival ends', () => {
        const { container } = render(
            <SettingsStoreProvider>
                <Arrival />
                <FeedsList rows={[subscription('s', 'f', 'Title', null)]} kit={KIT} colorOf={() => null} />
            </SettingsStoreProvider>,
        );
        const row = container.querySelector('.lib-row')!;

        fireEvent.click(screen.getByRole('button', { name: 'Arrive' }));
        expect(row.hasAttribute('data-arrived')).toBe(true);
        expect(row.className).toContain('bg-row-picked');
        expect(row.querySelector<HTMLInputElement>('input[type="checkbox"]')!.checked).toBe(false);

        fireEvent.click(screen.getByRole('button', { name: 'Leave' }));
        expect(row.hasAttribute('data-arrived')).toBe(false);
        expect(row.className).not.toContain('bg-row-picked');
    });
});
