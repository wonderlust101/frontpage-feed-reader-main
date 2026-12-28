// The drawer below lg: the header's tabs as rows, for whoever has more than one section.

import '../../../helpers/navigation';
import '../../../helpers/popover';
import { withDom } from '../../../helpers/dom';
import { render, screen, within } from '@testing-library/react';
import type { Route } from 'next';
import { describe, expect, test } from 'bun:test';
import type { ShellView } from '../../../../src/components/app-shell/nav-entries';
import { ShellProvider } from '../../../../src/components/app-shell/shell-context';
import { ShellNav } from '../../../../src/components/app-shell/sidebar/shell-nav';

withDom();

const FRONT_PAGE: ShellView = { href: '/all', label: 'Front Page', icon: 'all-items' };
const DISCOVER: ShellView = { href: '/discover' as Route, label: 'Discover', icon: 'website' };

function renderNav(sections: ShellView[]) {
    render(
        <ShellProvider homeHref="/all" sections={sections} previews={[]} categories={[]} pinned={[]} nav={null}>
            <ShellNav account={null} />
        </ShellProvider>,
    );
}

describe('ShellNav', () => {
    test('a reader\'s drawer has both sections', () => {
        renderNav([FRONT_PAGE, DISCOVER]);

        const rows = within(screen.getByRole('navigation', { name: 'Sections' })).getAllByRole('link');

        expect(rows.map((row) => row.getAttribute('href'))).toEqual(['/all', '/discover']);
    });

    test('a guest\'s one section gets no list of its own', () => {
        renderNav([FRONT_PAGE]);

        expect(screen.queryByRole('navigation', { name: 'Sections' })).toBeNull();
    });
});
