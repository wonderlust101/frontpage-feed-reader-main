// useMovedNotice: an article reached by the dead-list redirect says why in a toast, once, then drops ?moved from the
// address; only the two fixed messages ever show, never text from the address. Not a success: the feed glyph on Sky.

import { withDom } from '../../../helpers/dom';
import { render } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'bun:test';
import { StrictMode } from 'react';
import { useMovedNotice } from '../../../../src/app/(app)/_hooks/use-moved-notice';
import { FeedbackProvider, useFeedback } from '../../../../src/components/feedback/feedback-store';

withDom();

const ARTICLE = '/feed/the-verge/x7Kp2mQa';

afterEach(() => window.history.replaceState(null, '', '/'));

function Probe() {
    useMovedNotice();

    // The toast on screen, and how many toasts were ever shown.
    const shown = useFeedback((state) => state.queue.shown);
    const count = useFeedback((state) => state.lastId);

    return <output>{shown ? `${count}|${shown.windowMs}|${shown.icon}|${shown.disc}|${shown.lead}|${shown.message}` : `${count}|none`}</output>;
}

function arriveAt(address: string): string {
    window.history.replaceState(null, '', address);

    const { container } = render(
        <StrictMode>
            <FeedbackProvider>
                <Probe />
            </FeedbackProvider>
        </StrictMode>,
    );

    return container.textContent ?? '';
}

describe('useMovedNotice', () => {
    test('from a gone category: says so once, even in Strict Mode, and the address loses ?moved', () => {
        expect(arriveAt(`${ARTICLE}?moved=category`)).toBe('1|10000|feed|var(--color-field-sky)|Category renamed or deleted|The article opened in its feed.');
        expect(window.location.pathname + window.location.search).toBe(ARTICLE);
    });

    test('from a renamed feed', () => {
        expect(arriveAt(`${ARTICLE}?moved=feed`)).toBe('1|10000|feed|var(--color-field-sky)|Feed renamed|The article opened in its feed.');
        expect(window.location.search).toBe('');
    });

    test('any other value, or none, shows nothing and leaves the address alone', () => {
        expect(arriveAt(`${ARTICLE}?moved=%3Cscript%3E`)).toBe('0|none');
        expect(window.location.search).toBe('?moved=%3Cscript%3E');
        expect(arriveAt(ARTICLE)).toBe('0|none');
    });

    test('keeps the rest of the address', () => {
        arriveAt(`${ARTICLE}?moved=feed&x=1#top`);

        expect(window.location.search + window.location.hash).toBe('?x=1#top');
    });
});
