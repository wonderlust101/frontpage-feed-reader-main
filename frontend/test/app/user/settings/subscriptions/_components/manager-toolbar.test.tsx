// ManagerToolbar on a phone: View and sort names the view, or the filter it has on (or how many), since the sheet that
// sets them is closed and the list head only says how far the list narrowed.

import '../../../../../helpers/navigation';
import { withDom } from '../../../../../helpers/dom';
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'bun:test';
import { ManagerToolbar } from '../../../../../../src/app/user/settings/subscriptions/_components/manager-toolbar';
import { parseManagerQuery } from '../../../../../../src/app/user/settings/subscriptions/_lib/manager-view';
import { setMedia } from '../../../../../helpers/media';

withDom();

const PHONE = '(width < 40rem)';

afterEach(() => setMedia(PHONE, false));

function renderToolbar(params: Record<string, string>) {
    setMedia(PHONE, true);
    render(
        <ManagerToolbar
            query={parseManagerQuery(new URLSearchParams({ view: 'feeds', ...params }))}
            categoryNames={new Map([['design', 'Design']])}
            search=""
            onSearch={() => {}}
            viewHref={() => '/user/settings/subscriptions'}
            onQuery={() => {}}
            isSelecting={false}
            onSelecting={() => {}}
            filters={null}
        >
            {null}
        </ManagerToolbar>,
    );
}

describe('ManagerToolbar on a phone', () => {
    test('View and sort names the view alone while nothing filters it', () => {
        renderToolbar({});

        expect(screen.getByRole('button', { name: 'Feeds: change the view and sort' }).textContent).toBe('Feeds');
    });

    // Its name starts with what it shows, so a voice user can say the words they see.
    test('one filter on: the filter, the view only to a screen reader (only Feeds has filters)', () => {
        renderToolbar({ status: 'attention' });

        expect(screen.getByRole('button', { name: 'Needs attention, Feeds: change the view and sort' }).textContent).toBe('Needs attention');
    });

    test('two filters on: how many', () => {
        renderToolbar({ status: 'pinned', category: 'design' });

        expect(screen.getByRole('button', { name: '2 filters, Feeds, Design, Pinned: change the view and sort' }).textContent).toBe('2 filters');
    });
});
