import { afterEach, describe, expect, test } from 'bun:test';
import { SAVED_PREFERENCES, savedPreferencesScript } from '../../../src/lib/preferences/saved-preferences';
import { restoreGlobals, setGlobal } from '../../helpers/globals';

interface ScriptRun {
    dataset: Record<string, string>;
    // Fires the script's storage listener, as another tab's change would.
    fireStorage: () => void;
}

// Runs `script` against a fake <html>, `storage` and window listener; returns the data attributes and the listener.
function runScript(script: string, storage: Pick<Storage, 'getItem'>, dataset: Record<string, string> = {}): ScriptRun {
    let listener = () => {};

    setGlobal('localStorage', storage);
    new Function('document', 'addEventListener', script)({ documentElement: { dataset } }, (type: string, handler: () => void) => {
        if (type === 'storage')
            listener = handler;
    });

    return { dataset, fireStorage: () => listener() };
}

function storageHolding(stored: Record<string, string>): Pick<Storage, 'getItem'> {
    return { getItem: (key) => stored[key] ?? null };
}

const BLOCKED: Pick<Storage, 'getItem'> = {
    getItem: () => {
        throw new Error('blocked');
    },
};

afterEach(() => {
    restoreGlobals();
});

describe('savedPreferencesScript', () => {
    test('copies every known saved value onto <html>', () => {
        const storage = storageHolding({
            'frontpage-theme': 'dark',
            'frontpage-text-size': '200',
            'frontpage-reading-face': 'lexend',
            'frontpage-sidebar': 'collapsed',
        });
        const { dataset } = runScript(savedPreferencesScript(Object.values(SAVED_PREFERENCES)), storage);

        expect(dataset).toEqual({ theme: 'dark', textSize: '200', readingFace: 'lexend', sidebar: 'collapsed' });
    });

    test('copies the motion setting', () => {
        const { dataset } = runScript(savedPreferencesScript(Object.values(SAVED_PREFERENCES)), storageHolding({ 'frontpage-motion': 'reduce' }));

        expect(dataset).toEqual({ motion: 'reduce' });
    });

    test('ignores values the preference does not allow', () => {
        const { dataset } = runScript(savedPreferencesScript([SAVED_PREFERENCES.theme]), storageHolding({ 'frontpage-theme': 'purple' }));

        expect(dataset).toEqual({});
    });

    test('ignores tampered values that try to break out of the script', () => {
        const storage = storageHolding({ 'frontpage-motion': "reduce';alert(1)//", 'frontpage-text-size': '<script>' });
        const { dataset } = runScript(savedPreferencesScript(Object.values(SAVED_PREFERENCES)), storage);

        expect(dataset).toEqual({});
    });

    test('drops the old size values s, l and xl', () => {
        const sizes = ['s', 'l', 'xl'].map((old) => runScript(savedPreferencesScript([SAVED_PREFERENCES.textSize]), storageHolding({ 'frontpage-text-size': old })).dataset);

        expect(sizes).toEqual([{}, {}, {}]);
    });

    test('does nothing when storage is blocked', () => {
        // runScript would throw (and fail the test) if the script let the error out.
        const { dataset } = runScript(savedPreferencesScript([SAVED_PREFERENCES.theme]), BLOCKED);

        expect(dataset).toEqual({});
    });

    test("another tab's change sets and removes attributes", () => {
        const stored: Record<string, string> = { 'frontpage-theme': 'dark' };
        const { dataset, fireStorage } = runScript(savedPreferencesScript(Object.values(SAVED_PREFERENCES)), storageHolding(stored));

        stored['frontpage-motion'] = 'reduce';
        delete stored['frontpage-theme'];
        fireStorage();

        expect(dataset).toEqual({ motion: 'reduce' });

        stored['frontpage-motion'] = 'tampered';
        fireStorage();

        expect(dataset).toEqual({});
    });

    test('a storage event while storage is blocked changes nothing', () => {
        const { dataset, fireStorage } = runScript(savedPreferencesScript([SAVED_PREFERENCES.theme]), BLOCKED, { theme: 'dark' });

        // fireStorage would throw (and fail the test) if the listener let the error out.
        fireStorage();

        expect(dataset).toEqual({ theme: 'dark' });
    });
});
