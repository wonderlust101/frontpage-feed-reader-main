// The page's end: a way back to the front page.

import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { DiscoverEnd } from '../../../../src/features/discover/components/discover-end';
import { withDom } from '../../../helpers/dom';

withDom();

describe('DiscoverEnd', () => {
    test('says so, and leads to the front page', () => {
        render(<DiscoverEnd surprise={<button type="button">Surprise Me</button>} />);

        expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('You’ve Reached the End');
        expect(screen.getByRole('link', { name: 'Go to Your Front Page' }).getAttribute('href')).toBe('/all');
        expect(screen.getByText('Nothing caught your eye? Press Surprise Me and we’ll pick something for you.')).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Surprise Me' })).toBeTruthy();
    });
});
