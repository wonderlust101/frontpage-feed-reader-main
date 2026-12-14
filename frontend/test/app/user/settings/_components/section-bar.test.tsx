// SectionBar: on a section's page, the way up to Settings' home and the section's name; on the home, the way back to reading.

import { path } from '../../../../helpers/navigation';
import { withDom } from '../../../../helpers/dom';
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'bun:test';
import { readerCategoryHref } from '../../../../../src/lib/routes';
import { SettingsBackContext } from '../../../../../src/app/user/_lib/settings-back';
import { SectionBar } from '../../../../../src/app/user/settings/_components/section-bar';

withDom();

afterEach(() => {
    path.name = '/user';
});

describe('SectionBar', () => {
    test('a section\'s page leads back to Settings\' home and shows its name', () => {
        path.name = '/user/settings/subscriptions';

        const { container } = render(<SectionBar />);

        expect(screen.getByRole('link', { name: 'Settings' }).getAttribute('href')).toBe('/user/settings');
        expect(container.textContent).toContain('Subscriptions');
    });

    test('the home leads back to the reader page Settings was opened from, named and dotted', () => {
        path.name = '/user/settings';

        const { container } = render(
            <SettingsBackContext value={{ href: readerCategoryHref('photos'), label: 'Photos', color: 'var(--color-field-coral)' }}>
                <SectionBar />
            </SettingsBackContext>,
        );
        const back = screen.getByRole('link', { name: 'Back to Photos' });

        expect(back.getAttribute('href')).toBe('/user/c/photos');
        expect(container.querySelector('.field-dot')).not.toBeNull();
    });

    test('with no earlier page, the home leads back to All items', () => {
        path.name = '/user/settings';

        render(<SectionBar />);

        expect(screen.getByRole('link', { name: 'Back to All items' }).getAttribute('href')).toBe('/user');
    });
});
