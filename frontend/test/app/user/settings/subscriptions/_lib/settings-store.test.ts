// Settings' UI state as plain transitions: the selection (keyed by row), renames reopened after a refusal, folds, and the
// create form.

import { describe, expect, test } from 'bun:test';
import { createSettingsStore, isSettingsBusy } from '../../../../../../src/app/user/settings/subscriptions/_lib/settings-store';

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

    test('a folded group unfolds for a reopened rename', () => {
        const store = createSettingsStore();
        const { actions } = store.getState();

        actions.toggleCollapsed('category:a');
        actions.expandGroup('category:a');

        expect(store.getState().collapsed.has('category:a')).toBeFalse();
    });

    test('ending a create closes the form and empties it', () => {
        const store = createSettingsStore();
        const { actions } = store.getState();

        actions.setCreating(true);
        actions.setCreateDraft({ name: 'Craft', pickedField: null });
        actions.endCreate();

        expect(store.getState()).toMatchObject({ isCreating: false, createDraft: { name: '', pickedField: null } });
    });
});
