// SearchLoadError: what couldn't be searched, and Try Again; a failed try says so in the sentence's place.

import { withDom } from '../../../helpers/dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, mock, test } from 'bun:test';
import { SearchLoadError } from '../../../../src/components/app-shell/search/search-load-error';

withDom();

describe('SearchLoadError', () => {
    test('says the feeds weren’t searched, and tries again', () => {
        const onTryAgain = mock(() => {});

        render(<SearchLoadError retry={{ isBusy: false, failedTries: 0, lastTriedAt: null }} onTryAgain={onTryAgain} />);
        fireEvent.click(screen.getByRole('button', { name: 'Try Again' }));

        expect(screen.getByText('Your Feeds Didn’t Show Up')).toBeTruthy();
        expect(screen.getByRole('status').textContent).toBe('So we couldn’t search them.');
        expect(onTryAgain).toHaveBeenCalledTimes(1);
    });

    test('a failed try takes the sentence’s place', () => {
        render(<SearchLoadError retry={{ isBusy: false, failedTries: 3, lastTriedAt: new Date() }} onTryAgain={() => {}} />);

        expect(screen.getByRole('status').textContent).toMatch(/^Still a no-show\. We tried again at /);
    });
});
