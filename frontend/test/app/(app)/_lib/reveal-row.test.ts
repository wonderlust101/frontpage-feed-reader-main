// Whether a refused rename may reopen its field: not while the reader types elsewhere or a dialog is open; a row's
// checkbox having focus (Settings, after a rename) is no reason to wait.

import { withDom } from '../../../helpers/dom';
import { afterEach, describe, expect, test } from 'bun:test';
import { isBusyElsewhere } from '../../../../src/app/(app)/_lib/reveal-row';

withDom();

afterEach(() => {
    document.body.replaceChildren();
});

function focusOn(element: HTMLElement) {
    document.body.append(element);
    element.focus();
}

describe('isBusyElsewhere', () => {
    test('a text field with focus is busy', () => {
        focusOn(Object.assign(document.createElement('input'), { type: 'text' }));

        expect(isBusyElsewhere()).toBeTrue();
    });

    test("a row's category select with focus is busy", () => {
        focusOn(document.createElement('select'));

        expect(isBusyElsewhere()).toBeTrue();
    });

    test("a row's checkbox with focus is not", () => {
        focusOn(Object.assign(document.createElement('input'), { type: 'checkbox' }));

        expect(isBusyElsewhere()).toBeFalse();
    });

    test('an open dialog is busy, but the open drawer is not', () => {
        const drawer = document.createElement('dialog');

        drawer.setAttribute('data-drawer', '');
        drawer.setAttribute('open', '');
        document.body.append(drawer);
        expect(isBusyElsewhere()).toBeFalse();

        const confirm = document.createElement('dialog');

        confirm.setAttribute('open', '');
        document.body.append(confirm);
        expect(isBusyElsewhere()).toBeTrue();
    });
});
