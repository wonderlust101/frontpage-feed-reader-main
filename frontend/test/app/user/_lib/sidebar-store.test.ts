// The sidebar's UI state as plain transitions: forms and drafts, renames reopened after a refusal, folds, the page's
// category, and the "Saved" flash.

import { afterEach, describe, expect, jest, test } from 'bun:test';
import { createSidebarStore, isSidebarBusy } from '../../../../src/app/user/_lib/sidebar-store';
import { EMPTY_DRAFT } from '../../../../src/features/categories/reader-categories';

afterEach(() => {
    jest.useRealTimers();
});

function store(openCategory: string | null = null) {
    return createSidebarStore({ sort: 'yours', pathname: '/user', openCategory });
}

describe('sidebar store', () => {
    test('ending a create closes the form and empties its draft', () => {
        const sidebar = store();
        const { actions } = sidebar.getState();

        actions.startCreate();
        actions.setCreateDraft({ name: 'Craft', pickedField: 'sky' });
        actions.endCreate();

        expect(sidebar.getState()).toMatchObject({ isCreating: false, createDraft: EMPTY_DRAFT });
    });

    test('a rename starts from the name, and its draft follows the typing', () => {
        const sidebar = store();
        const { actions } = sidebar.getState();

        actions.startRename('/user/c/a', 'categories', 'Design');
        actions.setRenameDraft('Craft');

        expect(sidebar.getState().rename).toEqual({ href: '/user/c/a', group: 'categories', draft: 'Craft' });
    });

    test('a refused rename reopens that row with the typed name and why', () => {
        const sidebar = store();
        const problem = { message: 'You already have a category called that.', onField: true };

        sidebar.getState().actions.reopenRename({ href: '/user/f/x', group: 'feeds', draft: 'Film', problem });

        expect(sidebar.getState().rename).toEqual({ href: '/user/f/x', group: 'feeds', draft: 'Film', problem });
        expect(isSidebarBusy(sidebar.getState())).toBeTrue();
    });

    test('a category unfolds, then folds again', () => {
        const sidebar = store();
        const { actions } = sidebar.getState();

        actions.toggleExpanded('/user/c/a');
        expect(sidebar.getState().expanded.has('/user/c/a')).toBeTrue();

        actions.toggleExpanded('/user/c/a');
        expect(sidebar.getState().expanded.has('/user/c/a')).toBeFalse();
    });

    test("the first page's category starts open", () => {
        expect(store('/user/c/a').getState().expanded.has('/user/c/a')).toBeTrue();
    });

    test('a page opens its category once, so the reader can still fold it', () => {
        const sidebar = store();
        const { actions } = sidebar.getState();

        actions.openPage('/user/f/x', '/user/c/a');
        actions.toggleExpanded('/user/c/a');
        actions.openPage('/user/f/x', '/user/c/a');

        expect(sidebar.getState().expanded.has('/user/c/a')).toBeFalse();
    });

    test('a newer flash replaces the last, and each clears itself after two seconds', () => {
        jest.useFakeTimers();

        const sidebar = store();
        const { actions } = sidebar.getState();

        actions.showOnRow({ href: '/user/c/a', word: 'Saved' });
        jest.advanceTimersByTime(1_500);
        actions.showOnRow({ href: '/user/c/b', word: 'Filed' });
        jest.advanceTimersByTime(1_500);
        expect(sidebar.getState().saved).toEqual({ href: '/user/c/b', word: 'Filed' });

        jest.advanceTimersByTime(500);
        expect(sidebar.getState().saved).toBeNull();
    });

    test('a disposed store stops its flash timer', () => {
        jest.useFakeTimers();

        const sidebar = store();
        const { actions } = sidebar.getState();

        actions.showOnRow({ href: '/user/c/a', word: 'Saved' });
        actions.dispose();
        jest.advanceTimersByTime(2_000);

        expect(sidebar.getState().saved).toEqual({ href: '/user/c/a', word: 'Saved' });
    });

    test("taking back a refused rename's flash leaves another row's alone", () => {
        const sidebar = store();
        const { actions } = sidebar.getState();

        actions.showOnRow({ href: '/user/c/b', word: 'Saved' });
        actions.takeBackSaved('/user/c/a');
        expect(sidebar.getState().saved?.href).toBe('/user/c/b');

        actions.takeBackSaved('/user/c/b');
        expect(sidebar.getState().saved).toBeNull();
    });
});
