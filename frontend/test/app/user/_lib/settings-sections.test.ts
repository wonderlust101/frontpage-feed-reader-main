import { describe, expect, test } from 'bun:test';
import { SETTINGS_SECTIONS, settingsSectionAt } from '../../../../src/app/user/_lib/settings-sections';

describe('SETTINGS_SECTIONS', () => {
    test('each section has its own page under Settings, a name and a line on what it holds', () => {
        const hrefs = SETTINGS_SECTIONS.map((section) => section.href);

        expect(new Set(hrefs).size).toBe(hrefs.length);

        for (const section of SETTINGS_SECTIONS) {
            expect(section.href.startsWith('/user/settings/')).toBe(true);
            expect(section.label.trim()).not.toBe('');
            expect(section.description.trim()).not.toBe('');
        }
    });
});

describe('settingsSectionAt', () => {
    test('finds the section on its page and on pages below it', () => {
        expect(settingsSectionAt('/user/settings/subscriptions')?.label).toBe('Subscriptions');
        expect(settingsSectionAt('/user/settings/subscriptions/more')?.label).toBe('Subscriptions');
    });

    test('finds none on the home, off Settings, or on a path that only starts with the same letters', () => {
        expect(settingsSectionAt('/user/settings')).toBeUndefined();
        expect(settingsSectionAt('/user')).toBeUndefined();
        expect(settingsSectionAt('/user/settings/subscriptionsX')).toBeUndefined();
    });
});
