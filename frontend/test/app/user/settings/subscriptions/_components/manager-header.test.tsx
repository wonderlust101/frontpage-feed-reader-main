// ManagerHeader's New category: once the category is created, the form closes, that is said, and focus goes to the new
// category's row, so a keyboard reader isn't left on the page's <body>.

import '../../../../../helpers/navigation';
import { withDom } from '../../../../../helpers/dom';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { useRef, type ReactNode } from 'react';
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
});
