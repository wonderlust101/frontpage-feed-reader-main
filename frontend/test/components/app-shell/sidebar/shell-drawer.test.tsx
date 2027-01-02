// ShellDrawer when a tablet is turned with it open: it closes, and the focus goes on to the same place in the sidebar.

import { withDom } from '../../../helpers/dom';
import { resetMedia, setMedia } from '../../../helpers/media';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { ShellDrawer } from '../../../../src/components/app-shell/sidebar/shell-drawer';
import { DESKTOP } from '../../../../src/lib/breakpoints';

withDom();

beforeEach(() => setMedia(DESKTOP, false));
afterEach(() => resetMedia());

// The list, as both the drawer and the sidebar draw it.
const List = ({ keys }: { keys: string[] }) => (
    <div data-category-list>
        {keys.map((key) => (
            <div key={key} data-row-key={key}>
                <a href="#row" data-row-link>{key}</a>
            </div>
        ))}
    </div>
);

// `inSidebar`: null on Discover, which has none.
function draw(inSidebar: string[] | null) {
    render(
        <>
            <header>
                <ShellDrawer>
                    <List keys={['design', 'film']} />
                </ShellDrawer>
            </header>
            {inSidebar && (
                <aside id="shell-sidebar">
                    <button type="button" aria-controls="shell-sidebar">Sidebar</button>
                    <List keys={inSidebar} />
                </aside>
            )}
            <main id="main" tabIndex={-1}>The page</main>
        </>,
    );
}

const drawer = () => document.querySelector<HTMLDialogElement>('[data-drawer]')!;
const turn = () => act(async () => setMedia(DESKTOP, true));
const focused = () => document.activeElement;

function openOn(row: string) {
    act(() => screen.getByRole('button', { name: 'Open Menu' }).click());
    drawer().querySelector<HTMLElement>(`[data-row-key="${row}"] a`)!.focus();
}

test('text selected in the menu and let go of outside leaves it open; a press outside closes it', () => {
    draw(null);
    openOn('film');
    fireEvent.pointerDown(drawer().querySelector('a')!);
    fireEvent.click(drawer());
    expect(drawer().open).toBe(true);

    fireEvent.pointerDown(drawer());
    fireEvent.click(drawer());
    expect(drawer().open).toBe(false);
});

describe('a tablet turned to the wide layout', () => {
    test('closes the drawer, and the focus goes to the same row in the sidebar', async () => {
        draw(['design', 'film']);
        openOn('film');
        await turn();

        expect(drawer().open).toBe(false);
        await waitFor(() => expect(focused()?.matches('aside [data-row-key="film"] a')).toBe(true));
    });

    test('a row the sidebar doesn’t have leaves it on the page', async () => {
        draw(['design']);
        openOn('film');
        await turn();

        await waitFor(() => expect(focused()?.id).toBe('main'));
    });

    test('with the menu closed, focus on its button goes to the sidebar’s own', async () => {
        draw(['design', 'film']);
        screen.getByRole('button', { name: 'Open Menu' }).focus();
        await turn();

        await waitFor(() => expect(focused()?.getAttribute('aria-controls')).toBe('shell-sidebar'));
    });

    test('on a page without a sidebar it goes to the page', async () => {
        draw(null);
        screen.getByRole('button', { name: 'Open Menu' }).focus();
        await turn();

        await waitFor(() => expect(focused()?.id).toBe('main'));
    });
});
