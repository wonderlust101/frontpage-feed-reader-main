// SectionBar: on a section's page, the way back to Settings' home and the section's name; none on the home itself.

import { path } from '../../../../helpers/navigation';
import { withDom } from '../../../../helpers/dom';
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'bun:test';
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

    test('the home has no bar: it is the list of sections', () => {
        path.name = '/user/settings';

        const { container } = render(<SectionBar />);

        expect(container.childElementCount).toBe(0);
    });
});
