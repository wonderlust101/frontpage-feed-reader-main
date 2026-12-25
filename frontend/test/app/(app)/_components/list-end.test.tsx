// ListEnd: Load more and its caption, the same button when it fails, and "That's Everything" with Back to top; Load
// more coming into view asks for the next page, only while there is one to ask for.

import { withDom } from '../../../helpers/dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { ListEnd } from '../../../../src/app/(app)/_components/list-end';
import type { ListEndState } from '../../../../src/app/(app)/_lib/list-end-state';
import { restoreGlobals, setGlobal } from '../../../helpers/globals';
import { FakeIntersectionObserver, intersect, resetIntersections } from '../../../helpers/intersection-observer';

withDom();

beforeEach(() => setGlobal('IntersectionObserver', FakeIntersectionObserver));

afterEach(() => {
    restoreGlobals();
    resetIntersections();
});

function end(state: ListEndState, { onBackToTop = () => {}, onAutoLoad = () => {} } = {}) {
    return <ListEnd state={state} shown={30} total={214} onLoadMore={() => {}} onAutoLoad={onAutoLoad} onBackToTop={onBackToTop} />;
}

function renderEnd(state: ListEndState, onBackToTop = () => {}) {
    return render(end(state, { onBackToTop }));
}

describe('ListEnd', () => {
    test('offers the next page and says how many are shown', () => {
        renderEnd({ kind: 'more', next: 30 });

        expect(screen.getByRole('button', { name: 'Load 30 More' })).toBeTruthy();
        expect(screen.getByText('Showing 30 of 214')).toBeTruthy();
    });

    test('a failed load keeps the same button, now Try again, and says it failed', () => {
        const { rerender } = renderEnd({ kind: 'more', next: 30 });
        const button = screen.getByRole('button', { name: 'Load 30 More' });

        rerender(end({ kind: 'failed' }));

        expect(screen.getByRole('button', { name: 'Try Again' })).toBe(button);
        expect(screen.getByText('The Next Batch Didn’t Show Up')).toBeTruthy();
        expect(screen.getByText('Showing 30 of 214')).toBeTruthy();
    });

    test('the end says so, and Back to top goes back up', () => {
        const onBackToTop = mock(() => {});

        renderEnd({ kind: 'end' }, onBackToTop);
        fireEvent.click(screen.getByRole('button', { name: /Back to Top/ }));

        expect(screen.getByText('That’s Everything')).toBeTruthy();
        expect(onBackToTop).toHaveBeenCalledTimes(1);
    });

    test('Load more coming into view asks for the next page once, a fifth of a screen early', () => {
        const onAutoLoad = mock(() => {});

        render(end({ kind: 'more', next: 30 }, { onAutoLoad }));
        intersect();

        expect(onAutoLoad).toHaveBeenCalledTimes(1);
        expect(FakeIntersectionObserver.made[0]?.targets).toEqual([screen.getByRole('button', { name: 'Load 30 More' })]);
        expect(FakeIntersectionObserver.made[0]?.options?.rootMargin).toBe('0px 0px 100% 0px');
    });

    // A jump to the bottom puts the button on screen: it stays a button, so rows never land above the end in view.
    test('Load more already on screen asks for nothing; it waits for a press', () => {
        const onAutoLoad = mock(() => {});

        render(end({ kind: 'more', next: 30 }, { onAutoLoad }));
        intersect(true, 100);

        expect(onAutoLoad).not.toHaveBeenCalled();
    });

    // Tabbing onto the button must not add rows under the reader's focus; Enter does.
    test('with keyboard focus on Load more, coming into view asks for nothing until it is blurred', () => {
        const onAutoLoad = mock(() => {});

        render(end({ kind: 'more', next: 30 }, { onAutoLoad }));

        const button = screen.getByRole('button', { name: 'Load 30 More' });

        button.focus();
        intersect();
        expect(onAutoLoad).not.toHaveBeenCalled();

        button.blur();
        intersect();
        expect(onAutoLoad).toHaveBeenCalledTimes(1);
    });

    // A failed page waits for Try again, so offline there's no request loop.
    test.each<ListEndState>([{ kind: 'loading' }, { kind: 'failed' }, { kind: 'end' }])('while $kind, coming into view asks for nothing', (state) => {
        const onAutoLoad = mock(() => {});
        const { rerender } = render(end({ kind: 'more', next: 30 }, { onAutoLoad }));

        rerender(end(state, { onAutoLoad }));
        intersect();

        expect(onAutoLoad).not.toHaveBeenCalled();
    });
});
