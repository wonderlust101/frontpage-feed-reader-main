// NewCategoryButton: the "+" says whether its editor is open. CreateCategoryForm, as the sidebar's row editor, creates the
// category in the suggested colour.

import { withDom } from '../../../helpers/dom';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, jest, test } from 'bun:test';
import { useState } from 'react';
import { CreateCategoryForm, NewCategoryButton } from '../../../../src/features/categories/components/new-category';
import { EMPTY_DRAFT, type CreateResult } from '../../../../src/features/categories/reader-categories';

withDom();

describe('NewCategoryButton', () => {
    test('the "+" is named and says whether its editor is open', () => {
        const { rerender } = render(<NewCategoryButton expanded={false} />);

        expect(screen.getByRole('button', { name: 'New category' }).getAttribute('aria-expanded')).toBe('false');

        rerender(<NewCategoryButton expanded />);

        expect(screen.getByRole('button', { name: 'New category' }).getAttribute('aria-expanded')).toBe('true');
    });
});

describe('CreateCategoryForm as a row', () => {
    test('submitting creates the category in the suggested colour', async () => {
        const onCreate = jest.fn(async (): Promise<CreateResult> => ({ href: '/category/film', id: 'film' }));

        function Host() {
            const [draft, setDraft] = useState(EMPTY_DRAFT);

            return <CreateCategoryForm isRow suggestedField="leaf" draft={draft} onDraftChange={setDraft} onCreate={onCreate} onCancel={() => {}} />;
        }

        render(<Host />);

        const field = screen.getByRole('textbox', { name: 'New category' });

        fireEvent.change(field, { target: { value: 'Film' } });
        await act(async () => fireEvent.submit(field.closest('form') as HTMLFormElement));

        expect(screen.getByRole('button', { name: 'Color: Leaf' })).toBeTruthy();
        expect(onCreate).toHaveBeenCalledWith('Film', 'leaf');
    });
});
