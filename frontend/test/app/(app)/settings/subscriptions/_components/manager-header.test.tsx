// ManagerHeader: the tile's echo (chip, headline, counts and a status line that is always there), the page's Add feed,
// and New category, whose created category is said and focused, so a keyboard reader isn't left on the <body>.

import '../../../../../helpers/navigation';
import { withDom } from '../../../../../helpers/dom';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { useRef, type ReactNode } from 'react';
import { AddFeedContext, type AddFeedOptions } from '../../../../../../src/app/(app)/_components/add-feed';
import { ReaderSession } from '../../../../../../src/app/(app)/_components/reader-session';
import { ReaderNavStoreProvider } from '../../../../../../src/app/(app)/_lib/reader-nav-store';
import { useReaderLibrary } from '../../../../../../src/app/(app)/_hooks/use-reader-library';
import { ManagerHeader } from '../../../../../../src/app/(app)/settings/subscriptions/_components/manager-header';
import { categoryKey } from '../../../../../../src/app/(app)/settings/subscriptions/_lib/focus-library-row';
import { SettingsStoreProvider, useSettings } from '../../../../../../src/app/(app)/settings/subscriptions/_lib/settings-store';
import { FeedbackProvider } from '../../../../../../src/components/feedback/feedback-store';
import { stubApi, type ApiStub } from '../../../../../helpers/api';
import { CATEGORY_LIST, recordingFocus, SUBSCRIPTION_LIST, PREFERENCES, subscription, type FixtureLists } from '../../../../../helpers/reader';

withDom();

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
});

afterEach(() => {
    api.restore();
});

const LISTS: FixtureLists = { categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES };

function failing(id: string) {
    return { ...subscription(id, `f-${id}`, id, null), health: 'error' as const, lastError: { code: 'not_a_feed' as const, message: 'Not a feed', upstreamStatus: null, retryable: false } };
}

function sessionWith(lists: FixtureLists) {
    return function Wrapper({ children }: { children: ReactNode }) {
        return <Session lists={lists}>{children}</Session>;
    };
}

function Session({ children, lists = LISTS }: { children: ReactNode; lists?: FixtureLists }) {
    return (
        <ReaderSession lists={lists}>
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

function statusLine(): HTMLElement | null {
    return document.querySelector('[data-status-line]');
}

describe('ManagerHeader', () => {
    test('a healthy library: the counts, then "All feeds updating" in muted text', () => {
        render(<Page />, { wrapper: Session });

        expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Subscriptions');
        expect(screen.getByText('3 feeds · 2 categories').tagName).toBe('P');
        expect(statusLine()?.textContent).toBe('All feeds updating');
        expect(statusLine()?.classList.contains('text-muted')).toBe(true);
    });

    test('no feeds: nothing is updating, so the status line stays empty (keeping its place)', () => {
        render(<Page />, { wrapper: sessionWith({ ...LISTS, subscriptions: { subscriptions: [] } }) });

        expect(screen.getByText('0 feeds · 2 categories').tagName).toBe('P');
        expect(statusLine()?.textContent).toBe('');
    });

    test('failing feeds: the status line says how many need attention, in the error tone, and leads to them', () => {
        render(<Page />, { wrapper: sessionWith({ ...LISTS, subscriptions: { subscriptions: [...SUBSCRIPTION_LIST.subscriptions, failing('a'), failing('b')] } }) });

        const attention = screen.getByRole('link', { name: '2 feeds need attention' });

        expect(attention.getAttribute('href')).toBe('/settings/subscriptions?view=feeds&status=attention');
        expect(attention.classList.contains('text-error')).toBe(true);
        expect(attention.querySelector('svg') !== null).toBe(true);
        expect(statusLine()?.contains(attention)).toBe(true);
    });

    test('feeds that may all fix themselves are an amber line in other words', () => {
        const passing = (id: string) => ({ ...failing(id), health: 'error' as const, lastError: { code: 'http_5xx' as const, message: 'Down', upstreamStatus: 503, retryable: true } });

        render(<Page />, { wrapper: sessionWith({ ...LISTS, subscriptions: { subscriptions: [passing('a'), passing('b')] } }) });

        expect(screen.getByRole('link', { name: '2 feeds aren’t updating' }).classList.contains('text-warning')).toBe(true);
    });

    test('one failing feed: "1 feed needs attention"', () => {
        render(<Page />, { wrapper: sessionWith({ ...LISTS, subscriptions: { subscriptions: [failing('a')] } }) });

        expect(statusLine()?.textContent).toBe('1 feed needs attention');
    });

    test('while the lists load, the counts and status lines are there and empty, and both buttons are drawn', () => {
        api.answer('GET', '/api/subscriptions', { held: true, body: SUBSCRIPTION_LIST });
        render(<Page />, { wrapper: sessionWith({ ...LISTS, subscriptions: null }) });

        expect(statusLine()?.textContent).toBe('');
        expect(document.querySelector('[data-counts-line]')?.textContent).toBe('');
        expect(screen.getByRole('button', { name: 'New Category' }).parentElement).toBe(screen.getByRole('button', { name: 'Add Feed' }).parentElement);
    });

    test('a category created from New category is said, and its row takes focus', async () => {
        api.answer('POST', '/api/categories', { body: { category: { id: 'craft', slug: 'craft', name: 'Craft', color: null, position: 2, pinPosition: null } } });
        render(<Page />, { wrapper: Session });

        act(() => screen.getByRole('button', { name: 'New Category' }).click());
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

        act(() => screen.getByRole('button', { name: 'Add Feed' }).click());

        const addFeed = screen.getByRole('button', { name: 'Add Feed' });

        expect(opened.length).toBe(1);
        // In reading order, as in a dialog's button row: New category, then the primary (phones lift it on top with CSS).
        expect(addFeed.compareDocumentPosition(screen.getByRole('button', { name: 'New Category' })) === Node.DOCUMENT_POSITION_PRECEDING).toBe(true);
    });
});
