// ManagerHeader: the page's Add feed (Settings' sidebar has none) opens the dialog; once a category is created from New
// category, the form closes, that is said, and focus goes to its row, so a keyboard reader isn't left on the <body>.

import '../../../../../helpers/navigation';
import { withDom } from '../../../../../helpers/dom';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { useRef, type ReactNode } from 'react';
import { AddFeedContext, type AddFeedOptions } from '../../../../../../src/app/user/_components/add-feed';
import { ReaderSession } from '../../../../../../src/app/user/_components/reader-session';
import { ReaderNavStoreProvider } from '../../../../../../src/app/user/_lib/reader-nav-store';
import { useReaderLibrary } from '../../../../../../src/app/user/_hooks/use-reader-library';
import { ManagerHeader } from '../../../../../../src/app/user/settings/subscriptions/_components/manager-header';
import { categoryKey } from '../../../../../../src/app/user/settings/subscriptions/_lib/focus-library-row';
import { SettingsStoreProvider, useSettings } from '../../../../../../src/app/user/settings/subscriptions/_lib/settings-store';
import { FeedbackProvider } from '../../../../../../src/components/feedback/feedback-store';
import { stubApi, type ApiStub } from '../../../../../helpers/api';
import { CATEGORY_LIST, recordingFocus, SUBSCRIPTION_LIST, PREFERENCES } from '../../../../../helpers/reader';

withDom();

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
});

afterEach(() => {
    api.restore();
});

function Session({ children }: { children: ReactNode }) {
    return (
        <ReaderSession lists={{ categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES }}>
            <FeedbackProvider>
                <SettingsStoreProvider>
                    <ReaderNavStoreProvider>{children}</ReaderNavStoreProvider>
                </SettingsStoreProvider>
            </FeedbackProvider>
        </ReaderSession>
    );
}

// The header over a stand-in for the categories table: a row per category, keyed as Settings keys them.
function Page() {
    const headingRef = useRef<HTMLHeadingElement>(null);
    const library = useReaderLibrary(recordingFocus().focus).library;
    const announcement = useSettings((state) => state.announcement);

    return (
        <>
            <ManagerHeader headingRef={headingRef} library={library} />
            <table>
                <tbody>
                    {library.categories.state.categories.map((category) => (
                        <tr key={category.id} data-row-key={categoryKey(category.id)}>
                            <td>
                                <input type="checkbox" aria-label={`Select ${category.name}`} />
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
            <p role="status">{announcement}</p>
        </>
    );
}

describe('ManagerHeader', () => {
    test('a category created from New category is said, and its row takes focus', async () => {
        api.answer('POST', '/api/categories', { body: { category: { id: 'craft', name: 'Craft', color: null, position: 2, pinPosition: null } } });
        render(<Page />, { wrapper: Session });

        act(() => screen.getByRole('button', { name: 'New category' }).click());
        fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Craft' } });
        act(() => screen.getByRole('button', { name: 'Create' }).click());

        await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('checkbox', { name: 'Select Craft' })));
        expect(screen.getByRole('status').textContent).toBe('Created Craft.');
        expect(screen.queryByRole('textbox', { name: 'Name' })).toBeNull();
    });

    test('the header carries the page\'s Add feed, which opens the dialog', () => {
        const opened: (AddFeedOptions | undefined)[] = [];

        render(
            <AddFeedContext value={(options) => opened.push(options)}>
                <Page />
            </AddFeedContext>,
            { wrapper: Session },
        );

        act(() => screen.getByRole('button', { name: 'Add feed' }).click());

        const addFeed = screen.getByRole('button', { name: 'Add feed' });

        expect(opened.length).toBe(1);
        // In reading order, as in a dialog's button row: New category, then the primary (phones lift it on top with CSS).
        expect(addFeed.compareDocumentPosition(screen.getByRole('button', { name: 'New category' })) === Node.DOCUMENT_POSITION_PRECEDING).toBe(true);
    });
});
