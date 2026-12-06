// AddFeedForm puts its main button first, as Tab reaches it, its address shows an example and a modest hint, and a broken
// feed's box to replace it shows only when offered. Its states are covered through the dialog (add-feed-dialog.test.tsx).

import { withDom } from '../../../helpers/dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { AddFeedForm, type AddFeedStatus } from '../../../../src/features/subscriptions/components/add-feed-form';

withDom();

const noop = () => {};

type Replaces = Parameters<typeof AddFeedForm>[0]['replaces'];

function Form({ replaces, status = 'idle' }: { replaces?: Replaces; status?: AddFeedStatus }) {
    return (
        <AddFeedForm
            titleId="t"
            address=""
            onAddressChange={noop}
            categoryId={null}
            destinations={[{ id: null, name: 'Uncategorized', color: 'transparent' }]}
            onCategoryChange={noop}
            newCategory={null}
            status={status}
            replaces={replaces}
            note={null}
            onOpenFeed={null}
            onSubmit={noop}
            onStop={noop}
            onCancel={noop}
        />
    );
}

describe('AddFeedForm', () => {
    test('Add feed comes before Cancel', () => {
        render(<Form />);

        expect(screen.getAllByRole('button')).toEqual([screen.getByRole('button', { name: 'Add feed' }), screen.getByRole('button', { name: 'Cancel' })]);
    });

    test('an example address, and a hint that promises only what it can keep', () => {
        render(<Form />);

        expect(screen.getByLabelText<HTMLInputElement>('Site or feed address').placeholder).toBe('nngroup.com');
        expect(screen.getByText('Paste a blog or site’s address. We’ll find its feed if it has one.')).toBeTruthy();
    });

    test('a broken feed\'s box shows only when offered, ticked, with a hint that promises no Undo, and locks while searching', () => {
        const { rerender } = render(<Form />);

        expect(screen.queryByRole('checkbox')).toBeNull();

        const replaces = { title: 'CSS-Tricks', isTicked: true, onTickedChange: noop };

        rerender(<Form replaces={replaces} />);

        const box = screen.getByRole<HTMLInputElement>('checkbox', { name: /^Replace CSS-Tricks/ });

        expect(box.checked).toBe(true);
        expect(box.disabled).toBe(false);
        expect(document.getElementById(box.getAttribute('aria-describedby') ?? '')?.textContent).toBe('Stops following the broken feed once this one is added.');

        rerender(<Form replaces={replaces} status="searching" />);

        expect(box.disabled).toBe(true);
    });
});
