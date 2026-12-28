// The page's end: a way back to the front page.

import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { DiscoverEnd } from '../../../../src/features/discover/components/discover-end';
import { withDom } from '../../../helpers/dom';

withDom();

describe('DiscoverEnd', () => {
    test('says so, and leads to the front page', () => {
        render(<DiscoverEnd />);

        expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('You’ve Reached the End');
        expect(screen.getByRole('link', { name: 'Go to Your Front Page' }).getAttribute('href')).toBe('/all');
    });
});
