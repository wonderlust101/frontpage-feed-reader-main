// ShellFallback draws only what both shells share: no Add feed, no list and nothing at the header's end (an account, a
// guest's sign-in), so neither visitor's shell moves what it drew; on a Settings page, Settings' sidebar already.

import { path } from '../../../helpers/navigation';
import '../../../helpers/popover';
import { withDom } from '../../../helpers/dom';
import { render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'bun:test';
import { DISCOVER_MARK_SCRIPT, ShellFallback } from '../../../../src/app/(app)/_components/shell-fallback';

withDom();

afterEach(() => {
    path.name = '/all';
});

describe('ShellFallback', () => {
    test('has no Add feed, no account and only the toggle on the sidebar\'s first row', () => {
        render(<ShellFallback />);

        const firstRow = screen.getByRole('complementary', { name: 'Sidebar' }).firstElementChild as HTMLElement;

        expect(screen.queryAllByRole('button', { name: 'Add Feed', hidden: true }).length).toBe(0);
        expect(within(firstRow).getAllByRole('button').length).toBe(1);
        within(firstRow).getByRole('button', { name: 'Sidebar' });
        expect(screen.queryAllByRole('link', { name: /sign in|create account|settings/i, hidden: true }).length).toBe(0);
    });

    test('keeps the section tabs\' room, unseen and out of reach', () => {
        render(<ShellFallback />);

        const room = document.querySelector('[data-tab-room]') as HTMLElement;

        expect([...room.children].map((tab) => tab.textContent)).toEqual(['Front Page', 'Discover']);
        expect(room.classList.contains('invisible')).toBe(true);
        expect(room.getAttribute('aria-hidden')).toBe('true');
        expect(room.querySelectorAll('a, button').length).toBe(0);
        expect(screen.queryByRole('navigation', { name: 'Sections' })).toBeNull();
    });

    // An article's first HTML doesn't know its path, so there the browser marks it.
    test.each([['/discover/nasa/x7Kp2mQa', true], ['/discover', true], ['/discovery', false], ['/feed/nasa/x7Kp2mQa', false]])('before the server knows the path, %s is marked by the browser: %p', (pathname, isMarked) => {
        const dataset: Record<string, string> = {};

        new Function('location', 'document', DISCOVER_MARK_SCRIPT)({ pathname }, { currentScript: { dataset } });

        expect('onDiscover' in dataset).toBe(isMarked);
    });

    // The class hides it (a style sheet, which happy-dom doesn't load) once the mark stands before it.
    test('on Discover alone the sidebar is hidden from the start', () => {
        const isHidden = () => {
            const place = screen.getByRole('complementary', { name: 'Sidebar' }).parentElement!;

            return place.classList.contains('[[data-on-discover]~&]:hidden') && place.matches('[data-on-discover] ~ *');
        };

        path.name = '/discover';

        const { unmount } = render(<ShellFallback />);

        expect(isHidden()).toBe(true);
        unmount();

        path.name = '/all';
        render(<ShellFallback />);

        expect(isHidden()).toBe(false);
    });

    test('on a Settings page the sidebar is already Settings\' with its way back to All Items', () => {
        path.name = '/settings/subscriptions';
        render(<ShellFallback />);

        expect(screen.queryAllByRole('button', { name: 'Add Feed', hidden: true }).length).toBe(0);
        expect(screen.getAllByRole('link', { name: 'Back to Front Page', hidden: true }).length).toBeGreaterThan(0);
        expect(screen.getAllByRole('link', { name: 'Subscriptions', hidden: true }).length).toBeGreaterThan(0);
    });

    test('on the welcome nothing of the shell shows, and nothing in it can be reached', () => {
        path.name = '/welcome';

        const { container } = render(<ShellFallback />);
        const shell = container.querySelector('header')!.closest('.contents')!;

        // What the shell's class goes by: happy-dom has no Tailwind to hide it with.
        expect(shell.className).toContain('[[data-on-welcome]~&]:hidden');
        expect(shell.matches('[data-on-welcome] ~ *')).toBe(true);
    });

    test('on any other page the shell shows', () => {
        const { container } = render(<ShellFallback />);

        expect(container.querySelector('[data-on-welcome]')).toBeNull();
    });
});
