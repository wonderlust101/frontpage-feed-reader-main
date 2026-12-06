// The reader's text size steps: the saved values stay the same, and the labels say how much the whole page scales.

import { expect, test } from 'bun:test';
import { TEXT_SIZE_STEPS } from '../../../src/features/preferences/reader-preferences';

test('text size steps read as percentages', () => {
    expect(TEXT_SIZE_STEPS.map((step) => step.label)).toEqual(['90%', '100%', '110%', '120%']);
    expect(TEXT_SIZE_STEPS.map((step) => step.value)).toEqual(['s', 'auto', 'l', 'xl']);
});
