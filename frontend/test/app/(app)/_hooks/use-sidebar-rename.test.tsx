// useSidebarRename: the screen redraws when a rename starts or ends, never while the reader types in its field; the row
// editor opens in the row's place with the name and colour, saves a colour picked alone, and reopens with a refusal.

import '../../../helpers/navigation';
import { withDom } from '../../../helpers/dom';
import '../../../helpers/popover';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, jest, test } from 'bun:test';
import type { ReactNode } from 'react';
import { ReaderSession } from '../../../../src/app/(app)/_components/reader-session';
import { ReaderNavStoreProvider } from '../../../../src/app/(app)/_lib/reader-nav-store';
import { sidebarLookups } from '../../../../src/app/(app)/_lib/sidebar-rows';
import { SidebarStoreProvider, useSidebarStore } from '../../../../src/app/(app)/_lib/sidebar-store';
import { useReaderLibrary } from '../../../../src/app/(app)/_hooks/use-reader-library';
import { useSidebarRename } from '../../../../src/app/(app)/_hooks/use-sidebar-rename';
import { FeedbackProvider } from '../../../../src/components/feedback/feedback-store';
import { readerCategoryHref, readerFeedHref } from '../../../../src/lib/routes';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { CATEGORY_LIST, recordingFocus, SUBSCRIPTION_LIST, PREFERENCES } from '../../../helpers/reader';

withDom();

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
});

afterEach(() => api.restore());

const DESIGN_ROW = { id: 'design', href: readerCategoryHref('design'), name: 'Design', color: '' };
const CSS_ROW = { id: 'f-css', href: readerFeedHref('f-css'), name: 'CSS-Tricks', color: '' };

function Session({ children }: { children: ReactNode }) {
    return (
        <ReaderSession lists={{ categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES }}>
            <FeedbackProvider>
                <SidebarStoreProvider init={{ sort: 'yours', pathname: '/all', openCategory: null }}>
                    <ReaderNavStoreProvider>{children}</ReaderNavStoreProvider>
                </SidebarStoreProvider>
            </FeedbackProvider>
        </ReaderSession>
    );
}

describe('useSidebarRename', () => {
    test('typing in the field never redraws the screen; starting and ending a rename does, once each', () => {
        let renders = 0;
        const { focus } = recordingFocus();
        const { result } = renderHook(
            () => {
                renders += 1;

                const library = useReaderLibrary(focus).library;
                const lookups = sidebarLookups(library.categories.state.categories, library.subscriptions.state.subscriptions);

                return { rename: useSidebarRename({ library, lookups, showSaved: () => {} }), sidebar: useSidebarStore() };
            },
            { wrapper: Session },
        );
        const { actions } = result.current.sidebar.getState();
        const before = renders;

        act(() => actions.startRename(readerCategoryHref('design'), 'categories', 'Design'));
        expect(renders - before).toBe(1);

        const started = renders;

        act(() => actions.setRenameDraft('D'));
        act(() => actions.setRenameDraft('De'));
        act(() => actions.setRenameDraft('Des'));
        expect(renders - started).toBe(0);

        act(() => actions.endRename());
        expect(renders - started).toBe(1);
    });
});

describe('the sidebar row editor', () => {
    function renderEditor(showSaved: (href: string, message: string) => void = () => {}, row = DESIGN_ROW) {
        function Host() {
            const library = useReaderLibrary(recordingFocus().focus).library;
            const lookups = sidebarLookups(library.categories.state.categories, library.subscriptions.state.subscriptions);
            const { renameForm, startRename } = useSidebarRename({ library, lookups, showSaved });

            return (
                <>
                    <button type="button" onClick={() => startRename(row, 'categories')}>
                        Rename
                    </button>
                    {renameForm(row, 'categories')}
                </>
            );
        }

        render(
            <Session>
                <Host />
            </Session>,
        );
        act(() => screen.getByRole('button', { name: 'Rename' }).click());

        return screen.getByRole<HTMLInputElement>('textbox', { name: `Rename ${row.name}` });
    }

    test('opens in the row’s place with its name, selected, and its colour', () => {
        const field = renderEditor();

        expect(field.value).toBe('Design');
        expect(document.activeElement === field).toBe(true);
        expect(screen.getByRole('button', { name: 'Color: Sky' })).toBeTruthy();
    });

    test('a colour picked alone is saved, and the row says so', async () => {
        api.answer('PATCH', '/api/categories/design', { body: { category: { ...CATEGORY_LIST.categories[0], color: 'coral' } } });

        const showSaved = jest.fn();
        const field = renderEditor(showSaved);

        act(() => screen.getByRole('button', { name: 'Color: Sky' }).click());
        act(() => {
            fireEvent.pointerDown(screen.getByRole('radio', { name: 'Coral' }));
            fireEvent.click(screen.getByRole('radio', { name: 'Coral' }));
        });
        await act(async () => fireEvent.submit(field.closest('form') as HTMLFormElement));

        // The save answers after the editor has closed.
        await waitFor(() => expect(api.requests.find((request) => request.method === 'PATCH')?.body).toEqual({ color: 'coral' }));
        await act(async () => {});
        expect(showSaved).toHaveBeenCalledWith('design', 'Design is now Coral.', 'categories:design', DESIGN_ROW.href);
    });

    test('a name the server refuses reopens the editor with what was typed and why', async () => {
        api.answer('PATCH', '/api/categories/design', { status: 409, body: { error: { code: 'category_name_taken', message: '', retryable: false } } });

        const field = renderEditor();

        fireEvent.change(field, { target: { value: 'Craft' } });
        await act(async () => fireEvent.submit(field.closest('form') as HTMLFormElement));

        await waitFor(() => expect(screen.queryByRole('textbox', { name: 'Rename Design' }) !== null).toBe(true));

        const reopened = screen.getByRole<HTMLInputElement>('textbox', { name: 'Rename Design' });

        expect(reopened.value).toBe('Craft');
        expect(reopened.getAttribute('aria-invalid')).toBe('true');
        expect(document.getElementById(reopened.getAttribute('aria-describedby') ?? '')?.textContent).toBe('You already have a category called that.');
    });

    describe('for a feed', () => {
        const saved = (customTitle: string | null) => ({ body: { subscription: { ...SUBSCRIPTION_LIST.subscriptions[0]!, customTitle, title: customTitle ?? 'CSS-Tricks' } } });
        const sent = () => api.requests.filter((request) => request.method === 'PATCH').map(({ path, body }) => ({ path, body }));

        async function save(field: HTMLInputElement, title: string) {
            fireEvent.change(field, { target: { value: title } });
            await act(async () => fireEvent.submit(field.closest('form') as HTMLFormElement));
        }

        test('its own title is saved, and the row says so', async () => {
            api.answer('PATCH', '/api/subscriptions/s-css', saved('CSS news'));

            const showSaved = jest.fn();

            await save(renderEditor(showSaved, CSS_ROW), 'CSS news');

            await waitFor(() => expect(sent()).toEqual([{ path: '/api/subscriptions/s-css', body: { customTitle: 'CSS news' } }]));
            expect(showSaved).toHaveBeenCalledWith('f-css', 'Renamed to CSS news.', 'categories:f-css', CSS_ROW.href);
        });

        test('emptied, it goes back to the title its site gives', async () => {
            api.answer('PATCH', '/api/subscriptions/s-css', saved(null));

            const showSaved = jest.fn();

            await save(renderEditor(showSaved, CSS_ROW), '');

            await waitFor(() => expect(sent()).toEqual([{ path: '/api/subscriptions/s-css', body: { customTitle: null } }]));
            expect(showSaved).toHaveBeenCalledWith('f-css', 'Back to its own title.', 'categories:f-css', CSS_ROW.href);
        });

        test('refused by the server, the editor is back with what was typed and why', async () => {
            api.answer('PATCH', '/api/subscriptions/s-css', { status: 500, body: { error: { code: 'internal_error', message: '', retryable: true } } });
            await save(renderEditor(undefined, CSS_ROW), 'CSS news');

            const reopened = await screen.findByRole<HTMLInputElement>('textbox', { name: 'Rename CSS-Tricks' });

            expect(reopened.value).toBe('CSS news');
            expect(document.getElementById(reopened.getAttribute('aria-describedby') ?? '')?.textContent).toMatch(/hiccup on our side/);
        });
    });
});
