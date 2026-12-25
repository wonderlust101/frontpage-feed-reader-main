// SearchLoadError: what didn't load and what still works, with Try Again; a failed try says when, and what works stays.

import { withDom } from '../../../helpers/dom';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { expect, mock, test } from 'bun:test';
import { SearchLoadError } from '../../../../src/components/app-shell/search/search-load-error';

withDom();

test('a try that still finds no feeds says when, and keeps what works', async () => {
    const onTryAgain = mock(() => Promise.resolve());

    render(<SearchLoadError onTryAgain={onTryAgain} />);

    expect(screen.getByRole('status').textContent).toBe('Your feeds didn’t show up.');
    expect(screen.getByText(/You can still search categories and pages\./)).toBeTruthy();

    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Try Again' })));

    expect(onTryAgain).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('status').textContent).toMatch(/^Still a no-show at .+\.$/);
    expect(screen.getByText(/You can still search categories and pages\./)).toBeTruthy();
});
