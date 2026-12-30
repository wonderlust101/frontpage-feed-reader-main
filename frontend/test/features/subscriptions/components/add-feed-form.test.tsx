// AddFeedForm puts its main button first, as Tab reaches it, its field shows an example and a hint of what it takes, and a
// broken feed's box to replace it shows only when offered. Its states are covered through the dialog (add-feed-dialog.test.tsx).

import { withDom } from '../../../helpers/dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import type { ReactNode } from 'react';
import { AddFeedForm, type AddFeedStatus } from '../../../../src/features/subscriptions/components/add-feed-form';

withDom();

const noop = () => {};

type Replaces = Parameters<typeof AddFeedForm>[0]['replaces'];

interface FormProps { replaces?: Replaces; status?: AddFeedStatus; topics?: ReactNode; onSubmit?: () => void }

function Form({ replaces, status = 'idle', topics = null, onSubmit = noop }: FormProps) {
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
            topics={topics}
            note={null}
            onOpenFeed={null}
            onSubmit={onSubmit}
            onStop={noop}
            onCancel={noop}
        />
    );
}

describe('AddFeedForm', () => {
    test('Add feed comes before Cancel', () => {
        render(<Form />);

        expect(screen.getAllByRole('button')).toEqual([screen.getByRole('button', { name: 'Add Feed' }), screen.getByRole('button', { name: 'Cancel' })]);
    });

    test('takes an address or a topic, and says so', () => {
        render(<Form />);

        const field = screen.getByLabelText<HTMLInputElement>('Address or topic');

        expect(field.placeholder).toBe('nngroup.com or cooking');
        // With inputMode="url" an iPhone shows no space bar, so "world news" couldn't be typed.
        expect([field.type, field.getAttribute('inputmode')]).toEqual(['text', null]);
        expect(screen.getByText('Paste a site’s address, or type a topic like cooking.')).toBeTruthy();
    });

    test('in place of a broken feed, only an address will do', () => {
        render(<Form replaces={{ title: 'CSS-Tricks', isTicked: true, onTickedChange: noop }} />);

        expect(screen.getByLabelText<HTMLInputElement>('Site or feed address').placeholder).toBe('nngroup.com');
        expect(screen.getByText('Paste a blog or site’s address. We’ll find its feed if it has one.')).toBeTruthy();
    });

    test('a topic\'s feeds take the place of the category and Add Feed, and Enter adds nothing', () => {
        let submits = 0;

        render(<Form topics={<p>Four feeds</p>} onSubmit={() => submits++} />);

        expect(screen.getByText('Four feeds')).toBeTruthy();
        expect(screen.queryByLabelText('Category')).toBeNull();
        expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual(['Done']);

        fireEvent.submit(screen.getByLabelText('Address or topic'));
        expect(submits).toBe(0);
    });

    test('a broken feed\'s box shows only when offered, ticked, with a hint that promises no Undo, and locks while searching', () => {
        const { rerender } = render(<Form />);

        expect(screen.queryByRole('checkbox')).toBeNull();

        const replaces = { title: 'CSS-Tricks', isTicked: true, onTickedChange: noop };

        rerender(<Form replaces={replaces} />);

        const box = screen.getByRole<HTMLInputElement>('checkbox', { name: /^Replace CSS-Tricks/ });

        expect(box.checked).toBe(true);
        expect(box.disabled).toBe(false);
        expect(document.getElementById(box.getAttribute('aria-describedby') ?? '')?.textContent).toBe('We’ll unsubscribe you from the broken feed once this one’s added.');

        rerender(<Form replaces={replaces} status="searching" />);

        expect(box.disabled).toBe(true);
    });
});
