// A form that is busy with something other than saving says so, on its button and aloud.

import { withDom } from '../../../../../helpers/dom';
import { render, screen, waitFor } from '@testing-library/react';
import { expect, test } from 'bun:test';
import { LedgerForm } from '../../../../../../src/app/(app)/settings/account/_components/ledger-form';
import { FeedbackProvider, useFeedback } from '../../../../../../src/components/feedback/feedback-store';

withDom();

function Said() {
    return <output>{useFeedback((state) => state.said.message)}</output>;
}

test('a busy form shows its own words, and says them when slow', async () => {
    render(
        <FeedbackProvider>
            <LedgerForm isBusy submitLabel="Send Code" busyLabel="Sending…" closeLabel="Cancel" className="" onSubmit={async () => {}} onClose={() => {}}>
                <input />
            </LedgerForm>
            <Said />
        </FeedbackProvider>,
    );

    expect(screen.getByRole('button', { name: 'Sending…' }).getAttribute('aria-busy')).toBe('true');
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Sending…'), { timeout: 1500 });
});
