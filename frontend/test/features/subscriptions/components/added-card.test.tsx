// AddedCard: Undo and Add another feed, then Start reading before Done (on top when stacked on a phone); a description
// that only repeats the title is left out; a feed replacing a broken one says so.

import { withDom } from '../../../helpers/dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { AddedCard } from '../../../../src/features/subscriptions/components/added-card';

withDom();

const noop = () => {};

function card(description: string | null, replaces?: string) {
    render(
        <AddedCard
            titleId="c"
            feedId="f"
            title="Articles on Smashing"
            description={description}
            category={{ name: 'Design', color: 'transparent' }}
            details={null}
            replaces={replaces}
            onStartReading={noop}
            onAddAnother={noop}
            onUndo={noop}
            onDone={noop}
        />,
    );
}

describe('AddedCard', () => {
    test('Undo and Add another feed, then Start reading before Done', () => {
        card(null);

        expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual(['Undo', 'Add another feed', 'Start reading', 'Done']);
    });

    test('a description that only repeats the title is left out; a real one shows', () => {
        card('Recent content in Articles on Smashing');
        expect(screen.queryByText(/Recent content/)).toBeNull();

        card('Design and front-end articles');
        expect(screen.getByText('Design and front-end articles')).toBeTruthy();
    });

    test('a feed replacing a broken one says so from the start; without one, nothing', () => {
        card(null);
        expect(screen.queryByText(/^Replaces/)).toBeNull();

        card(null, 'CSS-Tricks');
        expect(screen.getByText(/^Replaces/).textContent).toBe('Replaces CSS-Tricks when you close this.');
    });
});
