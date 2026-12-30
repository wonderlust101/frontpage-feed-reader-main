// ListHead: over a list of rows it names their columns (unread, layout) for the eye; screen readers hear each row's own
// "14 unread" and "List layout", so the labels are hidden from them.

import { withDom } from '../../../../../helpers/dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { ListHead } from '../../../../../../src/app/(app)/settings/subscriptions/_components/list-head';

withDom();

const SELECT_ALL = { label: 'Select every feed shown', checked: false, mixed: false, onToggle: () => {} };

describe('ListHead', () => {
    test('names the unread and layout columns over a list of rows, for the eye only', () => {
        const { container } = render(<ListHead count="3 feeds" isNarrowed={false} isSelecting={false} onSelecting={() => {}} selectAll={SELECT_ALL} hasRows />);
        const labels = container.querySelector('.lib-columns');

        expect(labels?.textContent).toBe('UnreadLayout');
        expect(labels?.closest('[aria-hidden="true"]') !== null).toBe(true);
    });

    test('names nothing over an empty list', () => {
        const { container } = render(<ListHead count="0 feeds" isNarrowed={false} isSelecting={false} onSelecting={() => {}} selectAll={SELECT_ALL} hasRows={false} />);

        expect(container.querySelector('.lib-columns')).toBeNull();
    });

    // Voice control goes by the words on the screen.
    test('the box that picks every row is named by the words beside it first', () => {
        render(<ListHead count="3 feeds" isNarrowed={false} isSelecting onSelecting={() => {}} selectAll={SELECT_ALL} hasRows />);

        expect(screen.getByRole('checkbox').getAttribute('aria-label')).toBe('3 feeds, Select every feed shown');
    });
});
