// SampleFolders: the design system's sample rows draw the byline as the reader's rows do.

import { withDom } from '../../../helpers/dom';
import { render } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { SampleFolders } from '../../../../src/app/design-system/_components/sample-item-row';
import { SAMPLE_ITEMS } from '../../../../src/app/design-system/_data/sample-data';
import { found } from '../../../helpers/reader';

withDom();

describe('SampleFolders', () => {
    test('each byline is the reader\'s feed line: the sticker, then the name, ending with the arrow', () => {
        const sample = found(SAMPLE_ITEMS[0]);
        const { container } = render(<SampleFolders items={[sample]} color="var(--color-field-lemon)" />);
        const byline = found(container.querySelector('[data-byline]') ?? undefined);
        const arrow = byline.querySelector('svg');

        expect(byline.children.length).toBe(1);
        expect(byline.firstElementChild?.firstElementChild?.getAttribute('aria-hidden')).toBe('true');
        expect(byline.textContent).toEndWith(sample.source);
        expect(arrow?.getAttribute('aria-hidden')).toBe('true');
        expect(arrow?.previousSibling?.textContent).toBe(sample.source.at(-1));
    });
});
