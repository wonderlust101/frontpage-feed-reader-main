// The box for an emailed code: what it keeps of what is typed or pasted, and when a whole code sends itself.

import { withDom } from '../../../helpers/dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { CodeField } from '../../../../src/features/auth/components/code-field';

withDom();

const box = () => screen.getByLabelText<HTMLInputElement>('Code');
const selection = () => [box().selectionStart, box().selectionEnd];

function renderField() {
    const heard = { values: [] as string[], whole: 0 };

    function field(error?: string, attempt = 0) {
        return (
            <CodeField
                id="code"
                error={error}
                attempt={attempt}
                onChange={(event) => heard.values.push(event.target.value)}
                onWholeCode={() => {
                    heard.whole += 1;
                }}
            />
        );
    }

    const view = render(field());

    return { heard, refuse: (error: string, attempt: number) => view.rerender(field(error, attempt)) };
}

function insert(value: string, inputType: string) {
    fireEvent.input(box(), { target: { value }, inputType });
}

describe('six digits and nothing else', () => {
    test.each([
        ['123 456', '123456'],
        ['Your code is 123456', '123456'],
        ['123-456\n', '123456'],
        ['1234567890', '123456'],
    ])('%j pasted becomes %s, for the form too, and sends itself', (pasted, kept) => {
        const { heard } = renderField();

        insert(pasted, 'insertFromPaste');

        expect(box().value).toBe(kept);
        expect(heard).toEqual({ values: [kept], whole: 1 });
    });

    test.each([
        ['a letter', '12a', '12'],
        ['a space', '123 ', '123'],
        ['a seventh digit', '1234567', '123456'],
    ])('%s typed is dropped, and nothing is sent', (_, typed, kept) => {
        const { heard } = renderField();

        insert(typed, 'insertText');

        expect(box().value).toBe(kept);
        expect(heard).toEqual({ values: [kept], whole: 0 });
    });

    test('too few digits pasted are kept, and nothing is sent', () => {
        const { heard } = renderField();

        insert('code: 123', 'insertFromPaste');

        expect(box().value).toBe('123');
        expect(heard.whole).toBe(0);
    });

    // Writing to the box, even the same digits, puts the caret at the end.
    test('a digit typed in the middle leaves the caret there', () => {
        const { heard } = renderField();

        insert('1256', 'insertText');
        // As a browser does it: React hears of a value it didn't write.
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(box(), '12356');
        box().setSelectionRange(3, 3);
        fireEvent.input(box(), { inputType: 'insertText' });

        expect(heard.values).toEqual(['1256', '12356']);
        expect(selection()).toEqual([3, 3]);
    });

    // Added to the digits already there, it would be the part cut off.
    test.each([
        ['a whole code', '654 321', 0],
        ['a few digits', '65', 4],
    ])('%s pasted after other digits: what it replaces starts at the right place', (_, pasted, start) => {
        renderField();
        insert('1234', 'insertText');
        box().setSelectionRange(4, 4);
        fireEvent.paste(box(), { clipboardData: { getData: () => pasted } });

        expect(selection()).toEqual([start, 4]);
    });
});

describe('after a refused code', () => {
    test('the digits are selected if the focus is in the box, for the same answer twice too', () => {
        const { refuse } = renderField();

        insert('123456', 'insertText');
        box().focus();
        box().setSelectionRange(6, 6);
        refuse('Wrong.', 1);
        expect(selection()).toEqual([0, 6]);

        box().setSelectionRange(6, 6);
        refuse('Wrong.', 2);
        expect(selection()).toEqual([0, 6]);
    });

    test('nothing is selected when the focus is elsewhere', () => {
        const { refuse } = renderField();

        insert('123456', 'insertText');
        box().setSelectionRange(6, 6);
        refuse('Wrong.', 1);

        expect(selection()).toEqual([6, 6]);
    });

    test('a code too short isn’t selected: the next digit belongs to it', () => {
        const { refuse } = renderField();

        insert('123', 'insertText');
        box().focus();
        box().setSelectionRange(3, 3);
        refuse('Enter the 6-digit code from the email.', 1);

        expect(selection()).toEqual([3, 3]);
    });
});
