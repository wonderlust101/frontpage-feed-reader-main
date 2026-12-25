// MenuLoadError: its answer is one short line, kept free from the start.

import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { MenuLoadError } from '@/components/feedback/menu-load-error';
import { withDom } from '../../helpers/dom';

const menu = (failedTries: number) => (
    <MenuLoadError what="Your Feeds" retry={{ isBusy: false, failedTries, lastTriedAt: failedTries ? new Date() : null }} onTryAgain={() => {}} />
);

describe('the menu when its rows didn’t load', () => {
    withDom();

    test('keeps the line free, then says it in one short line', () => {
        const { rerender } = render(menu(0));
        const answer = screen.getByRole('status');

        expect(answer.textContent).toBe('');
        expect(answer.classList.contains('min-h-lh')).toBe(true);

        rerender(menu(1));
        expect(answer.textContent).toMatch(/^Still a no-show at .+\.$/);

        rerender(menu(2));
        expect(answer.textContent).toBe('Still a no-show after 2 tries.');
    });
});
