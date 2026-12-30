// What a refused change goes back to: the value the server last took, whatever else was on its way.

import { expect, test } from 'bun:test';
import { createLastSaved } from '../../src/lib/last-saved';

test('refused, refused: the value before both', () => {
    const colors = createLastSaved<string>();

    colors.begin('a', 'sky');
    colors.begin('a', 'coral');

    expect(colors.refused('a')).toBe('sky');
    expect(colors.refused('a')).toBe('sky');
});

test('saved, refused: the one that was saved', () => {
    const colors = createLastSaved<string>();

    colors.begin('a', 'sky');
    colors.begin('a', 'coral');
    colors.saved('a', 'coral');

    expect(colors.refused('a')).toBe('coral');
});

test('with nothing on its way, the next change starts from what shows; rows don’t mix', () => {
    const colors = createLastSaved<string>();

    colors.begin('a', 'sky');
    colors.begin('b', 'leaf');
    colors.saved('a', 'coral');
    colors.begin('a', 'rose');

    expect(colors.refused('a')).toBe('rose');
    expect(colors.refused('b')).toBe('leaf');
});
