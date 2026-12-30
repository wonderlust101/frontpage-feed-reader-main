// PatternsSection: its demos sit under the design system page's own h1, so none of them adds another.

import { withDom } from '../../../../helpers/dom';
import '../../../../helpers/navigation';
import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { PatternsSection } from '../../../../../src/app/design-system/_components/sections/patterns-section';

withDom();

describe('PatternsSection', () => {
    // A sample has no page of its own: its link would lead away, to "missing".
    test('no sample leads to an article or a feed of the app', () => {
        render(<PatternsSection />);

        const links = [...document.querySelectorAll('a')].map((link) => link.getAttribute('href') ?? '');

        expect(links.length).toBeGreaterThan(10);
        expect(links.filter((href) => /^\/(all|feed|category)\//.test(href) || href.includes('css-tricks.com'))).toEqual([]);
    });

    test('the article view demo adds no h1 to the page', () => {
        render(<PatternsSection />);

        expect(screen.queryAllByRole('heading', { level: 1 })).toHaveLength(0);
        expect(screen.getByRole('heading', { level: 4, name: 'Container queries in practice: three real layouts' })).toBeTruthy();
    });
});
