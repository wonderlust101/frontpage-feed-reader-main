// PatternsSection: its demos sit under the design system page's own h1, so none of them adds another.

import { withDom } from '../../../../helpers/dom';
import '../../../../helpers/navigation';
import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { PatternsSection } from '../../../../../src/app/design-system/_components/sections/patterns-section';

withDom();

describe('PatternsSection', () => {
    test('the article view demo adds no h1 to the page', () => {
        render(<PatternsSection />);

        expect(screen.queryAllByRole('heading', { level: 1 })).toHaveLength(0);
        expect(screen.getByRole('heading', { level: 4, name: 'Container queries in practice: three real layouts' })).toBeTruthy();
    });
});
