// SearchLoadError: what didn't load and what can still be searched, with Try Again; each failed try is a new answer, so it is
// read out.

import { withDom } from '../../../helpers/dom';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, mock, test } from 'bun:test';
import { MIN_BUSY_MS } from '../../../../src/lib/min-busy';
import { SearchLoadError } from '../../../../src/components/app-shell/search/search-load-error';

withDom();

describe('SearchLoadError', () => {
    test.each([
        ['feeds', { categories: false, feeds: true }, 'Your feeds didn’t show up.', 'You can still search categories and pages.'],
        ['categories', { categories: true, feeds: false }, 'Your categories didn’t show up.', 'You can still search feeds and pages.'],
        ['both', { categories: true, feeds: true }, 'Your feeds and categories didn’t show up.', 'You can still search pages.'],
    ] as const)('without the %s, says what is missing and what still works', (_, missing, lost, found) => {
        render(<SearchLoadError missing={missing} onTryAgain={() => Promise.resolve()} />);

        expect(screen.getByRole('status').textContent).toBe(lost);
        expect(screen.getByText((_text, element) => element?.tagName === 'P' && element.textContent === `${lost} ${found}`)).toBeTruthy();
    });

    test('a failed try still says what is missing, and each one is news to a screen reader', async () => {
        const onTryAgain = mock(() => Promise.resolve());

        render(<SearchLoadError missing={{ categories: false, feeds: true }} onTryAgain={onTryAgain} />);

        await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Try Again' })));
        await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Your feeds still didn’t show up.'));
        await act(() => new Promise((resolve) => setTimeout(resolve, MIN_BUSY_MS + 20)));

        await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Try Again' })));
        await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Your feeds still didn’t show up. Tried 2 times.'));
        expect(onTryAgain).toHaveBeenCalledTimes(2);
    });

    test('a try that works never says it failed: the bar has gone by then', async () => {
        const { unmount } = render(<SearchLoadError missing={{ categories: false, feeds: true }} onTryAgain={() => Promise.resolve()} />);
        const status = screen.getByRole('status');

        await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Try Again' })));
        expect(status.textContent).toBe('Your feeds didn’t show up.');
        unmount();
    });
});
