// A link's busy label: "Opening…" while the next page loads, in the same box as the label it replaces.

import { withDom } from '../../../helpers/dom';
import { linkStatus } from '../../../helpers/link';
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'bun:test';
import { OpeningLabel } from '../../../../src/app/(marketing)/_components/opening-label';

withDom();

afterEach(() => {
    linkStatus.pending = false;
});

describe('OpeningLabel', () => {
    test('says its own words, with Opening… kept hidden in its box', () => {
        render(<OpeningLabel>Try It Now</OpeningLabel>);

        expect(screen.getByText('Try It Now').className).not.toContain('invisible');
        expect(screen.getByText('Opening…').className).toContain('invisible');
    });

    test('says Opening… while the next page loads, keeping its own words in the box', () => {
        linkStatus.pending = true;
        render(<OpeningLabel>Try It Now</OpeningLabel>);

        expect(screen.getByText('Opening…').className).not.toContain('invisible');
        expect(screen.getByText('Try It Now').className).toContain('invisible');
    });

    test('in a short text link takes no room for it, before or during', () => {
        const { rerender } = render(<OpeningLabel isText>Sign In</OpeningLabel>);

        expect(screen.queryByText('Opening…')).toBeNull();

        linkStatus.pending = true;
        rerender(<OpeningLabel isText>Sign In</OpeningLabel>);

        expect(screen.getByText('Opening…').className).toContain('absolute');
        expect(screen.getByText('Sign In').className).toContain('invisible');
    });
});
