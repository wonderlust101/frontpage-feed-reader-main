// SampleFolders: the design system's sample rows draw the byline as the reader's rows do.

import { withDom } from '../../../helpers/dom';
import { render } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { SampleFolders } from '../../../../src/app/design-system/_components/sample-item-row';
import { SAMPLE_ITEMS } from '../../../../src/app/design-system/_data/sample-data';
import { found } from '../../../helpers/reader';

withDom();

describe('SampleFolders', () => {
    test('each byline is the reader\'s feed line: the sticker, then the name, with no arrow', () => {
        const sample = found(SAMPLE_ITEMS[0]);
        const { container } = render(<SampleFolders items={[sample]} color="var(--color-field-lemon)" />);
        const byline = found(container.querySelector('[data-byline]') ?? undefined);
        // The mid-width time ([data-lead]) leads the byline; the feed line follows it.
        const [line, ...rest] = byline.querySelectorAll(':scope > :not([data-lead])');

        expect(rest).toHaveLength(0);
        expect(line?.firstElementChild?.getAttribute('aria-hidden')).toBe('true');
        expect(line?.lastElementChild?.textContent).toBe(sample.source);
        expect(line?.lastElementChild?.children.length).toBe(0);
    });
});
