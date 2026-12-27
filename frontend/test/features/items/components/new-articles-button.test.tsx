// NewArticlesButton: what its two buttons are called and do, that pressing between or around them does nothing, and that it
// comes in once, rolls to a higher number, and is on its way out before the page hears of it.

import { withDom } from '../../../helpers/dom';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Activity } from 'react';
import { NewArticlesButton } from '../../../../src/features/items/components/new-articles-button';
import type { NewArticles } from '../../../../src/features/items/new-articles';

withDom();

const originalGetAnimations = HTMLElement.prototype.getAnimations;

let pressed: string[];
// The way out, which the test ends; null: nothing moves.
let wayOut: PromiseWithResolvers<Animation> | null;

beforeEach(() => {
    pressed = [];
    wayOut = null;
    HTMLElement.prototype.getAnimations = () => (wayOut ? [{ finished: wayOut.promise } as Animation] : []);
});

afterEach(() => {
    HTMLElement.prototype.getAnimations = originalGetAnimations;
});

function button(news: NewArticles = { count: 5, hasMore: false }, shown = true) {
    return (
        <Activity mode={shown ? 'visible' : 'hidden'}>
            <NewArticlesButton news={news} onShow={() => pressed.push('show')} onDismiss={() => pressed.push('dismiss')} />
        </Activity>
    );
}

function show(news?: NewArticles) {
    return render(button(news)).container;
}

const count = (value: number): NewArticles => ({ count: value, hasMore: false });
const showButton = () => screen.getByRole('button', { name: /^Show/ });
// What is on its way out of sight.
const leaving = () => [...document.querySelectorAll('[data-rolling="out"]')].map((part) => part.textContent);

describe('NewArticlesButton', () => {
    test.each([
        [{ count: 1, hasMore: false }, 'Show 1 New Article'],
        [{ count: 5, hasMore: false }, 'Show 5 New Articles'],
        [{ count: 30, hasMore: true }, 'Show 30+ New Articles'],
    ])('%p is called %p', (news, name) => {
        show(news);

        expect(screen.getAllByRole('button').map((button) => button.getAttribute('aria-label') ?? button.textContent)).toEqual([name, 'Dismiss new articles']);
    });

    test('each button does its own thing, once', async () => {
        show();
        fireEvent.click(screen.getByRole('button', { name: 'Show 5 New Articles' }));
        expect(pressed).toEqual(['show']);

        await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Dismiss new articles' })));
        expect(pressed).toEqual(['show', 'dismiss']);
    });

    test('a press between or around them does nothing', () => {
        const guard = show().querySelector('.new-articles-guard');

        expect(guard === null).toBe(false);
        fireEvent.click(guard!);
        expect(pressed).toEqual([]);
    });

    test('3 to 5: the number and its arrow roll, the old ones unheard, then only the new are there', () => {
        const { rerender } = render(button(count(3)));

        rerender(button(count(5)));
        expect(leaving()).toEqual(['', '3']);
        expect(document.querySelectorAll('[data-rolling="out"]:not([aria-hidden="true"])')).toHaveLength(0);
        expect(screen.getByRole('button', { name: 'Show 5 New Articles' })).toBeTruthy();

        fireEvent.animationEnd(document.querySelector('[data-rolling="out"]')!);
        expect(document.querySelectorAll('[data-rolling]')).toHaveLength(0);
        expect(showButton().textContent).toBe('Show 5 New Articles');
    });

    test('its first number, and a lower one, are just there', () => {
        const { rerender } = render(button(count(5)));

        expect(document.querySelectorAll('[data-rolling]')).toHaveLength(0);
        rerender(button(count(3)));
        expect(document.querySelectorAll('[data-rolling]')).toHaveLength(0);
        expect(showButton().textContent).toBe('Show 3 New Articles');
    });

    test('dismissed, it goes first and tells the page after, once however often × is pressed', async () => {
        wayOut = Promise.withResolvers();
        show();

        const dismiss = screen.getByRole('button', { name: 'Dismiss new articles' });

        await act(async () => fireEvent.click(dismiss));
        await act(async () => fireEvent.click(dismiss));
        expect(pressed).toEqual([]);

        await act(async () => wayOut?.resolve({} as Animation));
        expect(pressed).toEqual(['dismiss']);
    });

    test('gone before its way out ends, it tells the page nothing', async () => {
        wayOut = Promise.withResolvers();

        const { unmount } = render(button());

        await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Dismiss new articles' })));
        unmount();
        await act(async () => wayOut?.resolve({} as Animation));

        expect(pressed).toEqual([]);
    });

    test('there before the reader left the list, it is just there on Back', () => {
        const { container } = render(<NewArticlesButton news={count(5)} isBack onShow={() => {}} onDismiss={() => {}} />);

        expect(container.querySelector('.new-articles-frame')?.hasAttribute('data-moving')).toBe(false);
    });

    // Next keeps a page left behind hidden: the browser plays an animation again as it shows it.
    test('it comes in once, not again as its page is shown again', () => {
        const { container, rerender } = render(button());
        const frame = container.querySelector('.new-articles-frame')!;

        expect(frame.getAttribute('data-moving')).toBe('in');
        // A part of it ending its own move is not its arrival.
        fireEvent.animationEnd(showButton());
        expect(frame.getAttribute('data-moving')).toBe('in');
        fireEvent.animationEnd(frame);
        expect(frame.hasAttribute('data-moving')).toBe(false);

        rerender(button(undefined, false));
        rerender(button());
        expect(frame.hasAttribute('data-moving')).toBe(false);
    });
});
