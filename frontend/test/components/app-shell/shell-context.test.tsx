// ShellProvider: the shell's data for its header, sidebar and drawer, with the place the URL names worked out once.

import '../../helpers/navigation';
import { withDom } from '../../helpers/dom';
import { renderHook } from '@testing-library/react';
import { describe, expect, spyOn, test } from 'bun:test';
import type { ReactNode } from 'react';
import { shellEntries } from '../../../src/components/app-shell/nav-entries';
import { ShellProvider, useShell, type ShellData } from '../../../src/components/app-shell/shell-context';
import { ShellPathname } from '../../../src/components/app-shell/use-shell-place';
import { READER_HOME, readerCategoryHref, readerFeedHref } from '../../../src/lib/routes';

withDom();

const DATA: ShellData = {
    homeHref: READER_HOME,
    sections: [{ href: READER_HOME, label: 'Feed', icon: 'all-items' }],
    previews: [],
    categories: [{ href: readerCategoryHref('design'), name: 'Design', color: '' }],
    pinned: [{ href: readerFeedHref('f-css'), name: 'CSS-Tricks', color: '', tile: 'C' }],
};

describe('ShellProvider and useShell', () => {
    test('the place the URL names is worked out once, with the pins among the entries', () => {
        const { result } = renderHook(() => useShell(), {
            wrapper: ({ children }: { children: ReactNode }) => (
                <ShellPathname>
                    <ShellProvider {...DATA}>{children}</ShellProvider>
                </ShellPathname>
            ),
        });

        expect(result.current.homeHref).toBe(READER_HOME);
        expect(result.current.place).toEqual({ section: READER_HOME, category: READER_HOME });
        expect(result.current.entries).toEqual(shellEntries(DATA.categories, DATA.pinned));
    });

    test('a fallback shell, without the URL, has no place', () => {
        const { result } = renderHook(() => useShell(), {
            wrapper: ({ children }: { children: ReactNode }) => <ShellProvider {...DATA}>{children}</ShellProvider>,
        });

        expect(result.current.place).toEqual({ section: null, category: null });
    });

    test('outside a provider it says what is missing', () => {
        const quiet = spyOn(console, 'error').mockImplementation(() => {});

        expect(() => renderHook(() => useShell())).toThrow('useShell needs a ShellProvider');
        quiet.mockRestore();
    });
});
