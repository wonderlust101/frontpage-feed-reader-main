// SampleFolders: the design system's sample rows draw the byline as the reader's rows do.

import { withDom } from '../../../helpers/dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { SampleFolders } from '../../../../src/app/design-system/_components/sample-item-row';
import { SAMPLE_ITEMS } from '../../../../src/app/design-system/_data/sample-data';
import { found } from '../../../helpers/reader';

withDom();

describe('SampleFolders', () => {
    test('each byline\'s sticker and name sit in the reader\'s feed line', () => {
        const sample = found(SAMPLE_ITEMS[0]);
        const { container } = render(<SampleFolders items={[sample]} color="var(--color-field-lemon)" />);
        const byline = found(container.querySelector('[data-byline]') ?? undefined);
        const line = found(byline.firstElementChild ?? undefined);

        expect(byline.children.length).toBe(1);
        expect(line.className).toBe('flex min-w-0 max-w-full items-start gap-2');
        expect(screen.getByText(sample.source).parentElement === line).toBe(true);
    });
});
