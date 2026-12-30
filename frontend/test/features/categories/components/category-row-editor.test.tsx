// CategoryRowEditor: Enter saves the trimmed name, Escape cancels, the colour button changes the colour, and a refused or
// empty name turns the edge and the note to the error, tied to the focused field.

import '../../../helpers/popover';
import { withDom } from '../../../helpers/dom';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, jest, test } from 'bun:test';
import { useState } from 'react';
import { CategoryRowEditor } from '../../../../src/features/categories/components/category-row-editor';
import type { FieldId } from '../../../../src/features/categories/fields';
import type { FormProblem } from '../../../../src/features/categories/reader-categories';
import { resetMedia, setMedia } from '../../../helpers/media';

withDom();

interface EditorSetup {
    start?: string;
    onSubmit?: (name: string) => Promise<FormProblem | undefined>;
    onCancel?: () => void;
    onColor?: (field: FieldId) => void;
    initialProblem?: FormProblem;
    isInPlace?: boolean;
}

function Editor({ start = '', onSubmit = async () => undefined, onCancel = () => {}, onColor = () => {}, initialProblem, isInPlace }: EditorSetup) {
    const [name, setName] = useState(start);
    const [field, setField] = useState<FieldId>('sky');

    return (
        <CategoryRowEditor
            label="New Category"
            emptyPrompt="Category name"
            name={name}
            onNameChange={setName}
            color={{
                value: field,
                onChange: (next) => {
                    setField(next);
                    onColor(next);
                },
            }}
            submitLabel="Create"
            busyLabel="Creating…"
            onSubmit={onSubmit}
            onCancel={onCancel}
            initialProblem={initialProblem}
            isInPlace={isInPlace}
        />
    );
}

function noteOf(field: HTMLElement) {
    return document.getElementById(field.getAttribute('aria-describedby') ?? '');
}

describe('CategoryRowEditor', () => {
    test('opens with focus in the name and the key hint under it', () => {
        render(<Editor />);

        const field = screen.getByRole('textbox', { name: 'New Category' });

        expect(document.activeElement === field).toBe(true);
        expect(noteOf(field)?.textContent).toBe('Enter to create · Esc to cancel');
    });

    describe('on touch, where there is no Esc key', () => {
        beforeEach(() => setMedia('(pointer: coarse)', true));
        afterEach(resetMedia);

        test('a rename has a × that cancels it, and no note about keys', () => {
            const onCancel = jest.fn();

            render(<Editor start="Design" isInPlace onCancel={onCancel} />);

            const field = screen.getByRole('textbox', { name: 'New Category' });

            fireEvent.change(field, { target: { value: 'Designs' } });
            expect(noteOf(field)).toBeNull();

            fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
            expect(onCancel).toHaveBeenCalledTimes(1);
        });

        test('near the limit the count shows as ever', () => {
            render(<Editor start={'x'.repeat(45)} isInPlace />);

            expect(noteOf(screen.getByRole('textbox', { name: 'New Category' }))?.textContent).toBe('45 of 50 characters');
        });
    });

    test('with a keyboard there is no ×: Esc does it', () => {
        render(<Editor start="Design" isInPlace />);

        expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();
    });

    test('Enter submits the trimmed name', async () => {
        const onSubmit = jest.fn(async () => undefined);

        render(<Editor onSubmit={onSubmit} />);

        const field = screen.getByRole('textbox', { name: 'New Category' });

        fireEvent.change(field, { target: { value: '  Film  ' } });
        await act(async () => fireEvent.submit(field.closest('form') as HTMLFormElement));

        expect(onSubmit).toHaveBeenCalledWith('Film');
    });

    test('Escape cancels', () => {
        const onCancel = jest.fn();

        render(<Editor onCancel={onCancel} />);
        fireEvent.keyDown(screen.getByRole('textbox', { name: 'New Category' }), { key: 'Escape' });

        expect(onCancel).toHaveBeenCalledTimes(1);
    });

    test('Escape while composing text only cancels the word', () => {
        const onCancel = jest.fn();

        render(<Editor onCancel={onCancel} />);
        fireEvent.keyDown(screen.getByRole('textbox', { name: 'New Category' }), { key: 'Escape', isComposing: true });

        expect(onCancel).not.toHaveBeenCalled();
    });

    // The live region has to change to be read: typing empties it.
    test('a name refused twice for the same reason is read out twice', async () => {
        render(<Editor />);

        const field = screen.getByRole('textbox', { name: 'New Category' });
        const refuse = () => act(async () => fireEvent.submit(field.closest('form') as HTMLFormElement));

        await refuse();
        fireEvent.change(field, { target: { value: ' ' } });
        expect(screen.getByRole('status').textContent).toBe('');
        await refuse();
        expect(screen.getByRole('status').textContent).toBe('Give it a name.');
    });

    test('the colour button picks another colour', async () => {
        const onColor = jest.fn();

        render(<Editor onColor={onColor} />);
        act(() => screen.getByRole('button', { name: 'Color: Sky' }).click());
        // A pointer press saves the swatch it lands on.
        act(() => {
            fireEvent.pointerDown(screen.getByRole('radio', { name: 'Coral' }));
            fireEvent.click(screen.getByRole('radio', { name: 'Coral' }));
        });

        expect(onColor).toHaveBeenCalledWith('coral');
        await waitFor(() => expect(screen.queryByRole('button', { name: 'Color: Coral' }) !== null).toBe(true));
    });

    test('an empty name is refused in the note, which goes back to the hint as the reader types', async () => {
        const onSubmit = jest.fn(async () => undefined);

        render(<Editor onSubmit={onSubmit} />);

        const field = screen.getByRole('textbox', { name: 'New Category' });

        await act(async () => fireEvent.submit(field.closest('form') as HTMLFormElement));

        // The prompt in the empty field doesn't make an empty name acceptable.
        expect(field.getAttribute('placeholder')).toBe('Category name');
        expect(onSubmit).not.toHaveBeenCalled();
        expect(noteOf(field)?.textContent).toBe('Give it a name.');
        expect(field.getAttribute('aria-invalid')).toBe('true');
        expect(screen.getByRole('status').textContent).toBe('Give it a name.');

        fireEvent.change(field, { target: { value: 'F' } });

        expect(noteOf(field)?.textContent).toBe('Enter to create · Esc to cancel');
        expect(field.getAttribute('aria-invalid')).toBeNull();
    });

    test('reopened after a refusal, it shows why, tied to the focused field', () => {
        render(<Editor start="Film" initialProblem={{ message: 'You already have a category called Film.', onField: true }} />);

        const field = screen.getByRole('textbox', { name: 'New Category' });

        expect(noteOf(field)?.textContent).toBe('You already have a category called Film.');
        expect(field.getAttribute('aria-invalid')).toBe('true');
        expect(document.activeElement === field).toBe(true);
    });

    test('near the limit, the note counts the characters', () => {
        render(<Editor start={'x'.repeat(45)} />);

        expect(noteOf(screen.getByRole('textbox', { name: 'New Category' }))?.textContent).toBe('45 of 50 characters');
    });
});
