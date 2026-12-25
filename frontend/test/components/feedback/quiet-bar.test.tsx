// QuietRetryButton: a failed try is read out, each one in new words; one that works takes the bar away and says nothing.

import { withDom } from '../../helpers/dom';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { useState } from 'react';
import { MIN_BUSY_MS } from '../../../src/lib/min-busy';
import { QuietBar, QuietRetryButton } from '../../../src/components/feedback/quiet-bar';

withDom();

function Bar({ works }: { works: boolean }) {
    const [isGone, setIsGone] = useState(false);

    return !isGone && (
        <QuietBar icon="count" title="Couldn’t load unread count." action={<QuietRetryButton label="Count Again" busyLabel="Counting…" onPress={async () => setIsGone(works)} />}>
            Your articles are all here.
        </QuietBar>
    );
}

const press = () => act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Count Again' })));

describe('QuietRetryButton', () => {
    test('a failed try says when, the next how many', async () => {
        render(<Bar works={false} />);
        expect(screen.getByRole('status').textContent).toBe('');

        await press();
        await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/^Still a no-show at .+\.$/));
        await act(() => new Promise((resolve) => setTimeout(resolve, MIN_BUSY_MS + 20)));

        await press();
        await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Still a no-show after 2 tries.'));
    });

    test('one that works leaves nothing to read', async () => {
        render(<Bar works />);
        await press();
        await act(() => new Promise((resolve) => setTimeout(resolve, 200)));

        expect(screen.queryByRole('status')).toBeNull();
    });
});
