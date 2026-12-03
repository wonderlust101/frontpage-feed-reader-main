// Stores made per provider: each provider has its own, and reading one outside its provider says which.

import { withDom } from '../helpers/dom';
import { act, render, renderHook } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { createStore } from 'zustand/vanilla';
import { createStoreContext } from '../../src/lib/store-context';

interface Counter {
    count: number;
    add: () => void;
}

const counter = createStoreContext((start: number) => createStore<Counter>()((set) => ({ count: start, add: () => set((state) => ({ count: state.count + 1 })) })), 'useCounter');

withDom();

describe('createStoreContext', () => {
    test('each provider makes its own store, started from its init', () => {
        const stores: ReturnType<typeof counter.useStoreApi>[] = [];

        function Probe() {
            stores.push(counter.useStoreApi());

            return <span>{counter.useSelect((state) => state.count)}</span>;
        }

        const { container } = render(
            <>
                <counter.Provider init={1}>
                    <Probe />
                </counter.Provider>
                <counter.Provider init={10}>
                    <Probe />
                </counter.Provider>
            </>,
        );

        act(() => stores[0]?.getState().add());

        expect(container.textContent).toBe('210');
    });

    test('reading a store outside its provider names it', () => {
        expect(() => renderHook(() => counter.useSelect((state) => state.count))).toThrow('useCounter is only for use inside its provider');
    });
});
