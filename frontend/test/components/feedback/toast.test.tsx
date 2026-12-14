// Toast: a message cut for the eye (a long title) is heard whole: the shown text is hidden from screen readers and the
// whole one is read in its place.

import { withDom } from '../../helpers/dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { Toast } from '../../../src/components/feedback/toast';

withDom();

describe('Toast', () => {
    test('with `spoken`, the shown message is hidden from screen readers and the whole one read instead', () => {
        render(
            <Toast tone="error" lead="Couldn't mark" spoken='"A very long title, whole" as read.' onDismiss={() => {}}>
                &quot;A very long…&quot; as read.
            </Toast>,
        );

        expect(screen.getByText('"A very long…" as read.').getAttribute('aria-hidden')).toBe('true');
        expect(screen.getByText('"A very long title, whole" as read.').className).toContain('sr-only');
    });

    test('without it, the message is read as shown', () => {
        render(
            <Toast tone="done" lead="Saved." onDismiss={() => {}}>
                Container queries in practice.
            </Toast>,
        );

        expect(screen.getByText(/Container queries in practice\./).getAttribute('aria-hidden')).toBeNull();
        expect(document.querySelector('.sr-only:not(:empty)')?.textContent ?? '').not.toContain('Container queries');
    });
});
