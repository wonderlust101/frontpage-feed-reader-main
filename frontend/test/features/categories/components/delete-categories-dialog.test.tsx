// DeleteCategoriesDialog: what goes and what stays, said for one feed and for several.

import { withDom } from '../../../helpers/dom';
import { render, screen } from '@testing-library/react';
import { expect, test } from 'bun:test';
import { DeleteCategoriesDialog } from '../../../../src/features/categories/components/delete-categories-dialog';

withDom();

test.each([
    [['Design'], 0, 'It has no feeds.'],
    [['Design'], 1, 'Its 1 feed moves to Uncategorized, and its articles stay.'],
    [['Design'], 4, 'Its 4 feeds move to Uncategorized, and their articles stay.'],
    [['Design', 'Film'], 1, 'Design and Film go. Their 1 feed moves to Uncategorized, and its articles stay.'],
])('deleting %p with %p feeds: %s', (names, feedCount, text) => {
    render(<DeleteCategoriesDialog names={names} feedCount={feedCount} onConfirm={() => {}} onCancel={() => {}} />);

    expect(document.getElementById(screen.getByRole('dialog').getAttribute('aria-describedby') ?? '')?.textContent).toBe(text);
});
