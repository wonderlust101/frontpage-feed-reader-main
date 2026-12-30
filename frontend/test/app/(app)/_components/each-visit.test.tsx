// A page that starts anew each time the reader comes to it, though Next keeps it.

import { withDom } from '../../../helpers/dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, test } from 'bun:test';
import { Activity, useState } from 'react';
import { EachVisit } from '../../../../src/app/(app)/_components/each-visit';

withDom();

test('what a reader left on the page is gone when they come back, and stays while they are there', () => {
    const page = (mode: 'visible' | 'hidden') => <Activity mode={mode}><EachVisit><input aria-label="Name" /></EachVisit></Activity>;
    const { rerender } = render(page('visible'));
    const name = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Name', hidden: true });

    fireEvent.change(name(), { target: { value: 'Sam' } });
    rerender(page('visible'));
    expect(name().value).toBe('Sam');

    rerender(page('hidden'));
    rerender(page('visible'));
    expect(name().value).toBe('');
});

// What it reads as it opens (a code sent meanwhile, say) must be true then, not when they left.
test('it is built as the reader comes back, not as they leave', () => {
    let now = 'then';

    function Told() {
        const [told] = useState(() => now);

        return <p>{told}</p>;
    }

    const page = (mode: 'visible' | 'hidden') => <Activity mode={mode}><EachVisit><Told /></EachVisit></Activity>;
    const { rerender } = render(page('visible'));

    rerender(page('hidden'));
    now = 'now';
    rerender(page('visible'));
    expect(screen.getByText('now')).toBeTruthy();
});
