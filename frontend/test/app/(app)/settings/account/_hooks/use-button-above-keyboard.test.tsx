// A phone's keyboard over a form: how far the page scrolls so that the form's button shows above it.

import { withDom } from '../../../../../helpers/dom';
import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, test } from 'bun:test';
import { useRef } from 'react';
import { useButtonAboveKeyboard } from '../../../../../../src/app/(app)/settings/account/_hooks/use-button-above-keyboard';

withDom();

const { visualViewport, scrollBy } = window;

let viewport: EventTarget & { height: number; offsetTop: number; scale: number };
let scrolled: number[];

beforeEach(() => {
    viewport = Object.assign(new EventTarget(), { height: 844, offsetTop: 0, scale: 1 });
    scrolled = [];
    Object.assign(window, { visualViewport: viewport, scrollBy: (options: ScrollToOptions) => scrolled.push(options.top!) });
    document.documentElement.style.scrollPaddingTop = '112px';
});

afterEach(() => {
    document.documentElement.style.scrollPaddingTop = '';
    Object.assign(window, { visualViewport, scrollBy });
});

function Form({ focusOn }: { focusOn: string }) {
    const fields = useRef<HTMLDivElement>(null);

    useButtonAboveKeyboard(fields);

    return (
        <>
            <input aria-label="Elsewhere" autoFocus={focusOn === 'Elsewhere'} />
            <form>
                <div ref={fields}>
                    <input ref={place(309, 357)} aria-label="Code" autoFocus={focusOn === 'Code'} />
                </div>
                <button ref={place(498, 543)} type="submit">Change Email</button>
            </form>
        </>
    );
}

const place = (top: number, bottom: number) => (element: HTMLElement | null) => {
    if (element)
        element.getBoundingClientRect = () => ({ top, bottom }) as DOMRect;
};

function keyboardLeaves(height: number) {
    act(() => {
        viewport.height = height;
        viewport.dispatchEvent(new Event('resize'));
    });
}

test('nothing scrolls while the button shows', () => {
    render(<Form focusOn="Code" />);
    keyboardLeaves(560);

    expect(scrolled).toEqual([]);
});

test('covered by a keyboard that comes after the focus, the button is scrolled into view, with a little room', () => {
    render(<Form focusOn="Code" />);
    keyboardLeaves(420);

    expect(scrolled).toEqual([543 + 16 - 420]);
});

test('a keyboard already open from the step before counts too', () => {
    viewport.height = 420;
    render(<Form focusOn="Code" />);

    expect(scrolled).toEqual([139]);
});

test('when both don’t fit, the field stops under the page’s bars', () => {
    render(<Form focusOn="Code" />);
    keyboardLeaves(300);

    expect(scrolled).toEqual([309 - 112]);
});

test('it leaves the page alone when the reader is elsewhere on it, or has zoomed in', () => {
    const { unmount } = render(<Form focusOn="Elsewhere" />);

    expect(document.activeElement === screen.getByLabelText('Elsewhere')).toBe(true);
    keyboardLeaves(420);
    unmount();

    viewport.scale = 2;
    render(<Form focusOn="Code" />);
    keyboardLeaves(300);

    expect(scrolled).toEqual([]);
});
