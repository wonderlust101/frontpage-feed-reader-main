// LoadErrorCard: once a try has failed, what came of it takes the place of the why, so nothing under it moves.

import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { LoadErrorCard } from '@/components/feedback/load-error-card';
import { withDom } from '../../helpers/dom';

const WHY = 'Try again and we’ll go find them.';

const card = (failedTries: number, isOffline = false) => (
    <LoadErrorCard what="Your Articles" line={WHY} isOffline={isOffline} retry={{ isBusy: false, failedTries, lastTriedAt: failedTries ? new Date() : null }} onTryAgain={() => {}} />
);

describe('the card for something that didn’t load', () => {
    withDom();

    test('the answer takes the why’s place, in the same cell', () => {
        const { rerender } = render(card(0));
        const why = screen.getByText(WHY);

        expect(why.classList.contains('invisible')).toBe(false);
        expect(screen.getByRole('status').textContent).toBe('');

        rerender(card(1));

        const answer = screen.getByRole('status');

        expect(why.classList.contains('invisible')).toBe(true);
        expect(answer.textContent).toMatch(/^Still a no-show\. We tried again at .+\.$/);
        expect([why, answer].every((line) => line.classList.contains('row-start-2'))).toBe(true);
    });

    test('offline, the line that says to reconnect stays instead', () => {
        render(card(2, true));

        expect(screen.getByText(WHY).classList.contains('invisible')).toBe(false);
        expect(screen.getByRole('status').classList.contains('invisible')).toBe(true);
    });
});
