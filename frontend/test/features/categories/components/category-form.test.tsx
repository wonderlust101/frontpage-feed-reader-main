// A rename form reopened after the server refused the name: the reason shows, tied to the field, which has focus.

import { withDom } from '../../../helpers/dom';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, mock, test } from 'bun:test';
import { useState } from 'react';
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

    test('Escape while composing text only cancels the word; a name refused twice is read out twice', async () => {
        const onCancel = mock(() => {});

        function Form() {
            const [name, setName] = useState('');

            return <CategoryForm label="Rename" name={name} onNameChange={setName} submitLabel="Save" busyLabel="Saving…" onSubmit={async () => undefined} onCancel={onCancel} />;
        }

        render(<Form />);

        const field = screen.getByLabelText('Rename');
        const refuse = () => act(async () => fireEvent.submit(field.closest('form') as HTMLFormElement));

        fireEvent.keyDown(field, { key: 'Escape', isComposing: true });
        expect(onCancel).not.toHaveBeenCalled();

        await refuse();
        fireEvent.change(field, { target: { value: ' ' } });
        expect(screen.getByRole('status').textContent).toBe('');
        await refuse();
        expect(screen.getByRole('status').textContent).toBe('Give it a name.');
    });
});
