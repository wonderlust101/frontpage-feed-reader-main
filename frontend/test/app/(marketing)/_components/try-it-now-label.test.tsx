// Try it now's busy label: "Opening…" while /guest loads, in the same box as the label it replaces.

import { withDom } from '../../../helpers/dom';
import { linkStatus } from '../../../helpers/link';
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'bun:test';
import { TryItNowLabel } from '../../../../src/app/(marketing)/_components/try-it-now-label';

withDom();

afterEach(() => {
    linkStatus.pending = false;
});

describe('TryItNowLabel', () => {
    test('says Try it now, with Opening… kept hidden in its box', () => {
        render(<TryItNowLabel />);

        expect(screen.getByText('Try it now').className).not.toContain('invisible');
        expect(screen.getByText('Opening…').className).toContain('invisible');
        expect(screen.getByText('Opening…').getAttribute('aria-hidden')).toBe('true');
    });

    test('says Opening… while the guest page loads, keeping Try it now in the box', () => {
        linkStatus.pending = true;
        render(<TryItNowLabel />);

        expect(screen.getByText('Opening…').className).not.toContain('invisible');
        expect(screen.getByText('Opening…').getAttribute('aria-hidden')).toBe('false');
        expect(screen.getByText('Try it now').className).toContain('invisible');
    });
});
