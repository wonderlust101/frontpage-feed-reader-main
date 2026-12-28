// Where Ctrl K can go in Settings.

import { expect, test } from 'bun:test';
import { SETTINGS_PLACES } from '../../../../src/app/(app)/_lib/settings-places';

test('"Change Password" opens the Account page with its password form open', () => {
    expect(SETTINGS_PLACES.find((place) => place.label === 'Change Password')?.href).toBe('/settings/account?open=password');
});

test('every section is there under its own name', () => {
    expect(SETTINGS_PLACES.map((place) => place.label)).toEqual(['Settings', 'Settings › Subscriptions', 'Settings › Reading', 'Settings › Account', 'Change Password', 'Delete Account']);
});

test('"Delete Account" goes to its row on the Account page', () => {
    const place = SETTINGS_PLACES.find(({ label }) => label === 'Delete Account');

    expect(place?.href).toBe('/settings/account?open=delete');
    expect(place?.keywords).toEqual(['close account', 'remove account']);
});
