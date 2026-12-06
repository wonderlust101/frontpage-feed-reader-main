// Trail: the breadcrumb above a list page's title.

import { withDom } from '../../helpers/dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { readerCategoryHref } from '../../../src/lib/routes';
import { Trail } from '../../../src/components/ui/trail';

withDom();

describe('Trail', () => {
    test('is a Breadcrumb navigation whose first crumb links home', () => {
        render(<Trail home="/user" />);

        expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toBeTruthy();
        expect(screen.getByRole('link', { name: 'All items' }).getAttribute('href')).toBe('/user');
    });

    test('on a category page the category is plain text and nothing is aria-current', () => {
        const { container } = render(<Trail home="/user" category={{ name: 'Design', color: 'red' }} />);

        expect(screen.queryByRole('link', { name: 'Design' })).toBeNull();
        expect(screen.getByText('Design')).toBeTruthy();
        expect(container.querySelector('[aria-current]')).toBeNull();
    });

    test('on a feed page the category is a link and the feed is plain text', () => {
        render(<Trail home="/user" category={{ name: 'Design', color: 'red', href: readerCategoryHref('design') }} feed={{ id: 'f1', title: 'The Verge' }} />);

        expect(screen.getByRole('link', { name: 'Design' }).getAttribute('href')).toBe('/user/c/design');
        expect(screen.queryByRole('link', { name: 'The Verge' })).toBeNull();
    });

    test('a built-in category draws its icon in place of the field dot', () => {
        const { container } = render(<Trail home="/user" category={{ name: 'Uncategorized', color: 'grey', icon: 'empty-inbox' }} />);

        const crumb = screen.getByText('Uncategorized').closest('li');

        expect(crumb?.querySelector('svg')).toBeTruthy();
        expect(container.querySelector('.field-dot')).toBeNull();
    });

    test('a long last crumb keeps its full text, cut by CSS only', () => {
        const name = 'x'.repeat(200);

        render(<Trail home="/user" category={{ name, color: 'red' }} />);

        const last = screen.getByTitle(name);

        expect(last.textContent).toBe(name);
        expect(last.className).toContain('truncate');
    });
});
