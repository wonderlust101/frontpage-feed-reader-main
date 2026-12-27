// NewArticlesButton: what its two buttons are called and do, and that pressing between or around them does nothing.

import { withDom } from '../../../helpers/dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, test } from 'bun:test';
import { NewArticlesButton } from '../../../../src/features/items/components/new-articles-button';
import type { NewArticles } from '../../../../src/features/items/new-articles';

withDom();

let pressed: string[];

beforeEach(() => {
    pressed = [];
});

function show(news: NewArticles = { count: 5, hasMore: false }) {
    return render(<NewArticlesButton news={news} onShow={() => pressed.push('show')} onDismiss={() => pressed.push('dismiss')} />).container;
}

describe('NewArticlesButton', () => {
    test.each([
        [{ count: 1, hasMore: false }, 'Show 1 New Article'],
        [{ count: 5, hasMore: false }, 'Show 5 New Articles'],
        [{ count: 30, hasMore: true }, 'Show 30+ New Articles'],
    ])('%p is called %p', (news, name) => {
        show(news);

        expect(screen.getAllByRole('button').map((button) => button.getAttribute('aria-label') ?? button.textContent)).toEqual([name, 'Dismiss']);
    });

    test('each button does its own thing, once', () => {
        show();
        fireEvent.click(screen.getByRole('button', { name: 'Show 5 New Articles' }));
        expect(pressed).toEqual(['show']);

        fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
        expect(pressed).toEqual(['show', 'dismiss']);
    });

    test('a press between or around them does nothing', () => {
        const guard = show().querySelector('.new-articles-guard');

        expect(guard === null).toBe(false);
        fireEvent.click(guard!);
        expect(pressed).toEqual([]);
    });
});
