// The header's section tabs: real ones for a reader, their room alone for everyone else; and the width that keeps the
// header one row while fonts load (FR-26). Only a browser can measure the rows themselves.

import { afterEach, describe, expect, test } from 'bun:test';
import { render, screen, within } from '@testing-library/react';
import type { Route } from 'next';
import type { ShellView } from '@/components/app-shell/nav-entries';
import { ShellHeader } from '@/components/app-shell/shell-header';
import { ShellPathname, ShellProvider } from '@/components/app-shell/shell-context';
import { withDom } from '../../helpers/dom';
import { restoreGlobals, setGlobal } from '../../helpers/globals';
import { path } from '../../helpers/navigation';

withDom();

afterEach(() => {
    restoreGlobals();
    path.name = '/all';
});

const FRONT_PAGE: ShellView = { href: '/all', label: 'Front Page', icon: 'all-items' };
const DISCOVER: ShellView = { href: '/discover' as Route, label: 'Discover', icon: 'website' };

function renderHeader(sections: ShellView[] = [], tabRoom?: ShellView[]) {
    render(
        <ShellPathname>
            <ShellProvider homeHref="/all" sections={sections} previews={[]} categories={[]} pinned={[]} nav={null}>
                <ShellHeader drawer={null} end={<span>Sign Up</span>} tabRoom={tabRoom} />
            </ShellProvider>
        </ShellPathname>,
    );
}

describe('ShellHeader', () => {
    // A read between the two writes would have the whole page restyled twice.
    test('is measured once for both of its heights', () => {
        let reads = 0;

        setGlobal('ResizeObserver', class {
            constructor(private measure: () => void) {}

            observe(header: HTMLElement) {
                header.style.position = 'sticky';
                Object.defineProperty(header, 'offsetHeight', { get: () => ((reads += 1), 64) });
                this.measure();
            }

            disconnect() {}
        });
        renderHeader();

        const { style } = document.documentElement;

        expect(['--shell-header-h', '--shell-header-box'].map((name) => style.getPropertyValue(name))).toEqual(['64px', '64px']);
        expect(reads).toBe(1);
    });

    test('holds the logo at the width of its real letters while the wordmark shows on a phone', () => {
        renderHeader();

        const logo = screen.getByRole('link', { name: 'Frontpage' });

        expect(logo.classList.contains('min-[22.75rem]:max-[25.5rem]:w-36.5')).toBe(true);
    });

    test.each([
        ['/all', 'Front Page'],
        ['/category/design', 'Front Page'],
        ['/discover', 'Discover'],
        ['/discover/the-verge/x7Kp2mQa', 'Discover'],
    ])('on %s the current tab is %s', (pathname, current) => {
        path.name = pathname;
        renderHeader([FRONT_PAGE, DISCOVER], [FRONT_PAGE, DISCOVER]);

        const tabs = within(screen.getByRole('navigation', { name: 'Sections' })).getAllByRole('link');

        expect(tabs.map((tab) => [tab.textContent, tab.getAttribute('href')])).toEqual([['Front Page', '/all'], ['Discover', '/discover']]);
        expect(tabs.filter((tab) => tab.getAttribute('aria-current') === 'true').map((tab) => tab.textContent)).toEqual([current]);
        expect(document.querySelector('[data-tab-room]')).toBeNull();
    });

    test('a section\'s sticker is on its tab, and none of its name', () => {
        renderHeader([{ ...FRONT_PAGE, sticker: <span aria-hidden="true" data-sticker>+1</span> }, DISCOVER]);

        const tab = within(screen.getByRole('navigation', { name: 'Sections' })).getByRole('link', { name: 'Front Page' });

        expect(tab.querySelector('[data-sticker]')?.textContent).toBe('+1');
    });

    test('with one section, the others\' tabs keep their room, unseen and out of reach', () => {
        renderHeader([FRONT_PAGE], [FRONT_PAGE, DISCOVER]);

        const room = document.querySelector('[data-tab-room]') as HTMLElement;

        expect([...room.children].map((tab) => tab.textContent)).toEqual(['Front Page', 'Discover']);
        expect(room.classList.contains('invisible')).toBe(true);
        expect(room.getAttribute('aria-hidden')).toBe('true');
        expect(room.querySelectorAll('a, button').length).toBe(0);
        expect(screen.queryByRole('link', { name: 'Discover' })).toBeNull();
    });
});
