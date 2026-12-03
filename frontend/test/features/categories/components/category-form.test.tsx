// A rename form reopened after the server refused the name: the reason shows, tied to the field, which has focus.

import { withDom } from '../../../helpers/dom';
import { render } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { CategoryForm } from '../../../../src/features/categories/components/category-form';

withDom();

describe('CategoryForm', () => {
    test('opens with a refusal shown, tied to the focused field', () => {
        const { getByLabelText } = render(
            <CategoryForm
                label="Rename"
                name="Film"
                onNameChange={() => {}}
                submitLabel="Save"
                busyLabel="Saving…"
                onSubmit={async () => undefined}
                onCancel={() => {}}
                initialProblem={{ message: 'You already have a category called that.', onField: true }}
            />,
        );

        const field = getByLabelText('Rename');
        const note = document.getElementById(field.getAttribute('aria-describedby') ?? '');

        expect(note?.textContent).toBe('You already have a category called that.');
        expect(field.getAttribute('aria-invalid')).toBe('true');
        expect(document.activeElement).toBe(field);
    });
});
