// useSayCount through the manager: once a search or filter settles, screen readers hear what the list head shows ("1 of 3
// feeds"); opening the page says nothing.

import '../../../../../helpers/popover';
import { search, trackNavigations } from '../../../../../helpers/navigation';
import { withDom } from '../../../../../helpers/dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { ReaderSession } from '../../../../../../src/app/(app)/_components/reader-session';
import { SubscriptionsManager } from '../../../../../../src/app/(app)/settings/subscriptions/_components/subscriptions-manager';
import { FeedbackProvider } from '../../../../../../src/components/feedback/feedback-store';
import { stubApi, type ApiStub } from '../../../../../helpers/api';
import { CATEGORY_LIST, PREFERENCES, SharedLibrary, SUBSCRIPTION_LIST } from '../../../../../helpers/reader';

withDom();

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
    trackNavigations();
});

afterEach(() => {
    api.restore();
    mock.restore();
});

function open() {
    search.params = new URLSearchParams({ view: 'feeds' });
    render(
        <ReaderSession lists={{ categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES }}>
            <FeedbackProvider>
                <SharedLibrary>
                    <SubscriptionsManager />
                </SharedLibrary>
            </FeedbackProvider>
        </ReaderSession>,
    );
}

const spoken = () => screen.getAllByRole('status').map((region) => region.textContent?.trim()).filter(Boolean);

describe('useSayCount', () => {
    test('a search that settles says how far it narrowed the list', async () => {
        open();
        expect(spoken()).toEqual([]);
        fireEvent.change(screen.getByRole('searchbox', { name: 'Search feeds and categories' }), { target: { value: 'css' } });

        await waitFor(() => expect(spoken()).toContain('1 of 3 feeds'));
    });
});
