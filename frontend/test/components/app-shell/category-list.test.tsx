// CategoryList: the row being renamed is drawn by the shell's editor, and the editor is asked for that row only.

import '../../helpers/navigation';
import { withDom } from '../../helpers/dom';
import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, jest, test } from 'bun:test';
import { rowKey } from '../../../src/components/app-shell/arrange-kit';
import { CategoryList } from '../../../src/components/app-shell/category-list';
import type { ShellCategory } from '../../../src/components/app-shell/nav-entries';
import { READER_HOME, readerCategoryHref, readerFeedHref } from '../../../src/lib/routes';

withDom();

const DESIGN: ShellCategory = {
    href: readerCategoryHref('design'),
    name: 'Design',
    color: '',
    feeds: [
        { href: readerFeedHref('f-css'), name: 'CSS-Tricks', color: '', tile: 'C' },
        { href: readerFeedHref('f-ux'), name: 'UX Collective', color: '', tile: 'U' },
    ],
};
const FILM: ShellCategory = { href: readerCategoryHref('film'), name: 'Film', color: '' };

describe('CategoryList', () => {
    test('asks the editor for the row being renamed only, and draws it in that row', async () => {
        const rowEditor = jest.fn((row: ShellCategory) => <p>Editing {row.name}</p>);

        render(
            <CategoryList
                homeHref={READER_HOME}
                categories={[DESIGN, FILM]}
                currentHref={null}
                panel={{ rowEditor, editingKey: rowKey('categories', DESIGN.href), expanded: new Set([DESIGN.href]) }}
            />,
        );

        await waitFor(() => expect(screen.getByRole('link', { name: /CSS-Tricks/ })).toBeTruthy());
        expect(screen.getByText('Editing Design')).toBeTruthy();
        expect(screen.queryByRole('link', { name: /^Design/ })).toBeNull();
        expect(screen.getByRole('link', { name: /^Film/ })).toBeTruthy();
        expect(screen.getByRole('link', { name: /UX Collective/ })).toBeTruthy();
        expect(rowEditor.mock.calls.length).toBeGreaterThan(0);
        expect(rowEditor.mock.calls.every(([row]) => row.href === DESIGN.href)).toBe(true);
    });
});
