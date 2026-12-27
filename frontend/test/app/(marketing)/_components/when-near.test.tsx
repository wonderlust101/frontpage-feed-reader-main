// A part that loads when someone gets near it: the server's picture stands in until then, and stays if the script can't load.

import { withDom } from '../../../helpers/dom';
import { restoreGlobals, setGlobal } from '../../../helpers/globals';
import { FakeIntersectionObserver, intersect, resetIntersections } from '../../../helpers/intersection-observer';
import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { Component, useEffect, type ReactNode } from 'react';
import { whenNear } from '../../../../src/app/(marketing)/_components/when-near';

withDom();

beforeEach(() => {
    setGlobal('IntersectionObserver', FakeIntersectionObserver);
    isLive.mockClear();
});

afterEach(() => {
    restoreGlobals();
    resetIntersections();
    document.body.replaceChildren();
});

// Draws what the server drew, and says once it has taken over.
const isLive = mock();
const loadsPart = () => mock(() => Promise.resolve(LivePart));

function LivePart({ words }: { words: string }) {
    useEffect(() => isLive(words), [words]);

    return <p>{words}</p>;
}

// Any error a part throws takes the page's error page with it (app/error.tsx), so this stands in for that.
class ErrorPage extends Component<{ children: ReactNode }, { isFailed: boolean }> {
    override state = { isFailed: false };

    static getDerivedStateFromError() {
        return { isFailed: true };
    }

    override render() {
        return this.state.isFailed ? <p>Error page</p> : this.props.children;
    }
}

// The page as the server sent it, taken over by React.
async function hydrate(part: ReactNode) {
    const container = document.createElement('div');

    container.innerHTML = '<div class="landing-near"><div class="landing-far" aria-hidden="true" inert=""><p>Settings</p></div></div>';
    document.body.append(container);

    return await act(async () => render(<ErrorPage>{part}</ErrorPage>, { container, hydrate: true }));
}

describe('whenNear', () => {
    test('keeps the server’s picture and fetches nothing while the part is far', async () => {
        const load = loadsPart();
        const Part = whenNear(load);

        await hydrate(<Part words="Settings" />);

        expect(screen.getByText('Settings')).toBeTruthy();
        expect(load).not.toHaveBeenCalled();
        expect(isLive).not.toHaveBeenCalled();
    });

    for (const [wakesOnTab, times] of [[false, 0], [true, 1]] as const) {
        test(`${wakesOnTab ? 'loads' : 'waits'} when someone starts going by keyboard, ${wakesOnTab ? 'where' : 'unless'} there is something to use in it`, async () => {
            const load = loadsPart();
            const Part = whenNear(load, { wakesOnTab });

            await hydrate(<Part words="Settings" />);
            await act(async () => {
                window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' }));
                window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' }));
            });

            expect(load).toHaveBeenCalledTimes(times);
        });
    }

    test('loads once, a screen before it comes into view', async () => {
        const load = loadsPart();
        const Part = whenNear(load);

        await hydrate(<Part words="Settings" />);
        await act(async () => intersect(true));

        expect(FakeIntersectionObserver.made[0]?.options?.rootMargin).toBe('100% 0px');
        expect(FakeIntersectionObserver.made[0]?.isConnected).toBe(false);
        expect(load).toHaveBeenCalledTimes(1);
        expect(isLive).toHaveBeenCalledWith('Settings');
    });

    test('keeps the server’s picture when its script can’t load, and never brings up the error page', async () => {
        const Part = whenNear<{ words: string }>(() => Promise.reject(new Error('ChunkLoadError')));

        await hydrate(<Part words="Settings" />);
        await act(async () => intersect(true));

        expect(screen.getByText('Settings')).toBeTruthy();
        expect(screen.queryByText('Error page')).toBeNull();
    });

    test('loads at once after a soft navigation, where there is no server picture to keep', async () => {
        const Part = whenNear(loadsPart());

        await act(async () => render(<Part words="Settings" />));

        expect(isLive).toHaveBeenCalledWith('Settings');
    });

    test('works again for someone who left before reaching it and came back', async () => {
        const Part = whenNear(loadsPart());
        const { unmount } = await hydrate(<Part words="Settings" />);

        unmount();
        expect(FakeIntersectionObserver.made[0]?.isConnected).toBe(false);

        await act(async () => render(<Part words="Back again" />));
        expect(isLive).toHaveBeenCalledWith('Back again');
    });
});
