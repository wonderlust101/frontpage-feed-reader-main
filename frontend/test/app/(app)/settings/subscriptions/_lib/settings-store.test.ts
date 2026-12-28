// Settings' UI state as plain transitions: the selection (keyed by row), renames reopened after a refusal, folds, and the
// create form, and announcements.

import { describe, expect, test } from 'bun:test';
import { createSettingsStore, isSettingsBusy } from '../../../../../../src/app/(app)/settings/subscriptions/_lib/settings-store';

function selection(store: ReturnType<typeof createSettingsStore>) {
    return [...store.getState().selected].sort();
}

describe('settings store', () => {
    test('a tick adds a row, a second takes it away, and the row is remembered', () => {
        const store = createSettingsStore();
        const { actions } = store.getState();

        actions.toggle('feed:a');
        expect(selection(store)).toEqual(['feed:a']);

        actions.toggle('feed:a');
        expect(selection(store)).toEqual([]);
        expect(store.getState().lastToggled).toBe('feed:a');
    });

    test('select-all ticks every row shown, then none, and leaves rows outside the view alone', () => {
        const store = createSettingsStore();
        const { actions } = store.getState();

        actions.toggle('feed:hidden');
        actions.toggleShown(['feed:a', 'feed:b']);
        expect(selection(store)).toEqual(['feed:a', 'feed:b', 'feed:hidden']);

        actions.toggleShown(['feed:a', 'feed:b']);
        expect(selection(store)).toEqual(['feed:hidden']);
    });

    test('rows the server deleted leave the selection; the rest stay', () => {
        const store = createSettingsStore();
        const { actions } = store.getState();

        actions.selectAll(['category:a', 'category:b', 'feed:c']);
        actions.dropGone(new Set(['category:a']));

        expect(selection(store)).toEqual(['category:b', 'feed:c']);
    });

    test('clearing empties the selection', () => {
        const store = createSettingsStore();
        const { actions } = store.getState();

        actions.selectAll(['feed:a']);
        actions.clearSelection();

        expect(selection(store)).toEqual([]);
    });

    test('a refused rename reopens with what was typed and why, and a new rename starts clean', () => {
        const store = createSettingsStore();
        const { actions } = store.getState();

        actions.reopenRename({ key: 'feed:a', draft: 'Film', error: 'Taken.' });
        expect(store.getState()).toMatchObject({ renaming: 'feed:a', refused: { key: 'feed:a', draft: 'Film', error: 'Taken.' } });
        expect(isSettingsBusy(store.getState())).toBeTrue();

        actions.startRename('feed:b');
        expect(store.getState()).toMatchObject({ renaming: 'feed:b', refused: null });
    });

    test('ending a create closes the form and empties it', () => {
        const store = createSettingsStore();
        const { actions } = store.getState();

        actions.setCreating(true);
        actions.setCreateDraft({ name: 'Craft', pickedField: null });
        actions.endCreate();

        expect(store.getState()).toMatchObject({ isCreating: false, createDraft: { name: '', pickedField: null } });
    });

    // A category's heading, or the box for all feeds shown, is the reader's own choice as much as one feed's box.
    test('the tour’s examples go with the reader’s own first tick, a whole category’s too', () => {
        const store = createSettingsStore();
        const { actions } = store.getState();

        actions.tickForTour(['feed:a', 'feed:b']);
        actions.toggleShown(['feed:c', 'feed:d']);
        expect([...store.getState().selected]).toEqual(['feed:c', 'feed:d']);

        actions.tickForTour(['feed:a', 'feed:b']);
        actions.toggleShown(['feed:a', 'feed:c']);
        expect([...store.getState().selected]).toEqual(['feed:a', 'feed:c']);
    });

    test('an arrival stays through a cleared selection, and goes with a tick, a select-all or a search', () => {
        const store = createSettingsStore();
        const { actions } = store.getState();
        const moves = [
            () => actions.toggle('feed:b'),
            () => actions.toggleShown(['feed:b']),
            () => actions.selectAll(['feed:b']),
            () => actions.setSearch('x'),
        ];

        for (const move of moves) {
            actions.setArrived('feed:a');
            actions.clearSelection();
            expect(store.getState().arrivedKey).toBe('feed:a');

            move();
            expect(store.getState().arrivedKey).toBeNull();
        }
    });

    // Next keeps the page while hidden, so a second "Manage in Settings" on the same feed says the same words again.
    test('the same announcement twice running still changes the text, so it is read again', () => {
        const store = createSettingsStore();
        const { actions } = store.getState();
        const said = ['Showing A', 'Showing A', 'Showing A'].map((message) => {
            actions.announce(message);

            return store.getState().announcement;
        });

        expect(new Set(said).size).toBe(2);
        expect(said[0]).not.toBe(said[1]);
        expect(said[1]).not.toBe(said[2]);
        expect(said.every((text) => text.trim() === 'Showing A')).toBe(true);
    });
});
