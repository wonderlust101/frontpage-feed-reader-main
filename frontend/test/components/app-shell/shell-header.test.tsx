// The widths that keep the header one row while fonts load (FR-26); only a browser can measure the rows themselves.

import { describe, expect, test } from 'bun:test';
import { render, screen } from '@testing-library/react';
import type { Route } from 'next';
import { ShellHeader } from '@/components/app-shell/shell-header';
import { ShellProvider } from '@/components/app-shell/shell-context';
import { withDom } from '../../helpers/dom';
import '../../helpers/navigation';

withDom();

function renderHeader() {
    render(
        <ShellProvider homeHref={'/feed' as Route} sections={[]} previews={[]} categories={[]} pinned={[]} nav={null}>
            <ShellHeader drawer={null} end={<span>Sign Up</span>} />
        </ShellProvider>,
    );
}

describe('ShellHeader', () => {
    test('keeps a little less room at the end on a narrow phone', () => {
        renderHeader();

        const end = screen.getByText('Sign Up').parentElement!;

        expect(end.classList.contains('min-w-18')).toBe(true);
        expect(end.classList.contains('min-[25.5rem]:min-w-26')).toBe(true);
    });

    test('holds the logo at the width of its real letters while the wordmark shows on a phone', () => {
        renderHeader();

        const logo = screen.getByRole('link', { name: 'Frontpage' });

        expect(logo.classList.contains('min-[22.75rem]:max-[25.5rem]:w-36.5')).toBe(true);
    });
});
