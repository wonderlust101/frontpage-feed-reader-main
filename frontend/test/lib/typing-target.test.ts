// What counts as typing, for the keyboard shortcuts that step aside while the reader types: text entry and selects
// (their letters pick an option), never a checkbox or button, so Ctrl/Cmd+Z still reaches Undo from a ticked row.

import { describe, expect, test } from 'bun:test';
import { isTypingTarget } from '../../src/lib/typing-target';

function input(type: string): HTMLInputElement {
    return Object.assign(document.createElement('input'), { type });
}

describe('isTypingTarget', () => {
    test('text fields, a textarea and a select are typing', () => {
        const fields = ['text', 'search', 'email', 'password', 'number', 'date'].map(input);

        for (const target of [...fields, document.createElement('textarea'), document.createElement('select')])
            expect(isTypingTarget(target)).toBeTrue();
    });

    test('editable content is typing', () => {
        const editable = document.createElement('div');

        editable.contentEditable = 'true';

        expect(isTypingTarget(editable)).toBeTrue();
    });

    test('a checkbox, a radio and a button are not', () => {
        for (const type of ['checkbox', 'radio', 'button', 'submit'])
            expect(isTypingTarget(input(type))).toBeFalse();
    });

    test('nothing, or a plain element, is not', () => {
        expect(isTypingTarget(null)).toBeFalse();
        expect(isTypingTarget(document.createElement('a'))).toBeFalse();
    });
});
