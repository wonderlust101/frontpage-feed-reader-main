// Surprise Me goes to another category than the one being read, with the focus on its name.

import { withDom } from '../../../../helpers/dom';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import { useEffect } from 'react';
import { SurpriseMe } from '../../../../../src/app/(app)/discover/_components/surprise-me';
import { DiscoverStoreProvider, useDiscoverStore } from '../../../../../src/features/discover/discover-store';

withDom();

let store: ReturnType<typeof useDiscoverStore>;
let random: ReturnType<typeof spyOn<Math, 'random'>> | undefined;

afterEach(() => random?.mockRestore());

function Page() {
    const own = useDiscoverStore();

    useEffect(() => {
        store = own;
    });

    return (
        <>
            <SurpriseMe />
            {['food', 'science', 'design'].map((id) => (
                <section key={id} id={id} className="discover-panel" ref={(panel) => void (panel && (panel.scrollIntoView = () => {}))}>
                    <h3 tabIndex={-1}>{id}</h3>
                </section>
            ))}
        </>
    );
}

describe('SurpriseMe', () => {
    test.each([[0, 'food'], [0.5, 'design'], [0.99, 'design']])('with %p it goes to %s, never to the one being read', (chance, goal) => {
        random = spyOn(Math, 'random').mockReturnValue(chance);
        render(<DiscoverStoreProvider><Page /></DiscoverStoreProvider>);
        act(() => store.getState().actions.read(['science']));

        act(() => void fireEvent.click(screen.getByRole('button', { name: 'Surprise Me' })));

        expect(store.getState().current[0]).toBe(goal);
        expect(document.activeElement?.textContent).toBe(goal);
    });

    test('with nowhere to go it stays', () => {
        render(<DiscoverStoreProvider><SurpriseMe /></DiscoverStoreProvider>);

        const button = screen.getByRole('button', { name: 'Surprise Me' });

        button.focus();
        fireEvent.click(button);

        expect(document.activeElement === button).toBe(true);
    });
});
