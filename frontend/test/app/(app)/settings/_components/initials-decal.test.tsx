// The initials on the reader's sticker: a wide pair is drawn smaller, or it would run into the paper curl.

import { withDom } from '../../../../helpers/dom';
import { render } from '@testing-library/react';
import { expect, test } from 'bun:test';
import { InitialsDecal } from '../../../../../src/app/(app)/settings/_components/initials-decal';

withDom();

test.each([
    ['AL', 40],
    ['GB', 40],
    ['M', 40],
    ['WM', 32],
    ['AW', 32],
    ['李小', 32],
    ['🇵🇭A', 32],
])('%s is drawn at %i', (initials, size) => {
    const { container } = render(<InitialsDecal initials={initials} />);

    expect(container.querySelector('text')?.getAttribute('font-size')).toBe(String(size));
});
