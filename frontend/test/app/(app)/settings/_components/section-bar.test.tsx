// SectionBar: on a section's page, the way up to Settings' home and the section's name; on the home, the way back to reading.

import { path } from '../../../../helpers/navigation';
import { withDom } from '../../../../helpers/dom';
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'bun:test';
import { readerCategoryHref } from '../../../../../src/lib/routes';
import { SettingsBackContext } from '../../../../../src/app/(app)/_lib/settings-back';
import { SectionBar } from '../../../../../src/app/(app)/settings/_components/section-bar';

withDom();

afterEach(() => {
    path.name = '/all';
});

describe('SectionBar', () => {
    test('a section\'s page leads back to Settings\' home and shows its name', () => {
        path.name = '/settings/subscriptions';

        const { container } = render(<SectionBar />);

        expect(screen.getByRole('link', { name: 'Settings' }).getAttribute('href')).toBe('/settings');
        expect(container.textContent).toContain('Subscriptions');
    });

    test('the home leads back to the reader page Settings was opened from, named and dotted', () => {
        path.name = '/settings';

        const { container } = render(
            <SettingsBackContext value={{ href: readerCategoryHref('photos'), label: 'Photos', color: 'var(--color-field-coral)' }}>
                <SectionBar />
            </SettingsBackContext>,
        );
        const back = screen.getByRole('link', { name: 'Back to Photos' });

        expect(back.getAttribute('href')).toBe('/category/photos');
        expect(container.querySelector('.field-dot')).not.toBeNull();
    });

    test('with no earlier page, the home leads back to All Items', () => {
        path.name = '/settings';

        render(<SectionBar />);

        expect(screen.getByRole('link', { name: 'Back to Front Page' }).getAttribute('href')).toBe('/all');
    });
});
