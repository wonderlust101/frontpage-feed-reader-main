// Which of the tour's controls a page has: known only once it has settled, and kept up with from then on.

import { withDom } from '../../../helpers/dom';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test';
import { useControls } from '../../../../src/features/hints/hooks/use-controls';

withDom();

const query = (selector: string) => document.querySelector<HTMLElement>(selector)!;

let page: HTMLElement;

const change = (edit: () => void) => act(async () => {
    edit();
    await Bun.sleep(0);
});

beforeEach(() => {
    page = document.createElement('div');
    page.innerHTML = `
        <header><button data-tour="menu-button" style="display: none">Menu</button><button data-tour="search">Search</button></header>
        <main>
            <h1>Front Page</h1>
            <ul>
                <li><span data-tour="story-dot">1 hr ago</span></li>
                <li><span data-tour="story-dot">2 hr ago</span></li>
            </ul>
        </main>`;
    document.body.append(page);
});

afterEach(() => page.remove());

describe('useControls', () => {
    test('names each control that shows, once', () => {
        const { result } = renderHook(() => useControls('/all', 'front-page'));

        expect(result.current).toEqual(['search', 'story-dot']);
    });

    test('knows nothing while a skeleton stands in for the list, or before the page has its title', async () => {
        query('ul').setAttribute('data-skeleton', '');

        const { result } = renderHook(() => useControls('/all', 'front-page'));

        expect(result.current).toBeNull();

        query('h1').remove();
        await change(() => query('ul').removeAttribute('data-skeleton'));
        expect(result.current).toBeNull();

        await change(() => query('main').prepend(document.createElement('h1')));
        expect(result.current).toEqual(['search', 'story-dot']);
    });

    test('a page kept hidden behind this one counts for nothing', () => {
        query('main').insertAdjacentHTML('beforeend', '<div style="display: none"><p data-skeleton></p><i data-tour="follow"></i></div>');

        const { result } = renderHook(() => useControls('/all', 'front-page'));

        expect(result.current).toEqual(['search', 'story-dot']);
    });

    test('hears of a control that comes or goes, also by its style alone', async () => {
        const { result } = renderHook(() => useControls('/all', 'front-page'));

        await change(() => document.querySelectorAll('li').forEach((row) => row.remove()));
        expect(result.current).toEqual(['search']);

        await change(() => query('[data-tour="menu-button"]').removeAttribute('style'));
        expect(result.current).toEqual(['menu-button', 'search']);
    });

    test('doesn’t look at the page again for the bubble’s own moves, which come with every scroll', async () => {
        page.insertAdjacentHTML('beforeend', '<div class="hint-layer"><div class="hint-bubble"></div></div>');
        renderHook(() => useControls('/all', 'front-page'));

        const looks = spyOn(document, 'querySelectorAll');
        // Its own only: a page an earlier test opened may still be waited for (focusPageHeading, 5 seconds).
        const ownLooks = () => looks.mock.calls.filter(([selector]) => selector === 'main h1').length;

        try {
            await change(() => {
                query('.hint-bubble').style.width = '10px';
                query('.hint-layer').toggleAttribute('data-away', true);
            });
            expect(ownLooks()).toBe(0);

            await change(() => query('ul').toggleAttribute('data-changed', true));
            expect(ownLooks()).toBeGreaterThan(0);
        } finally {
            looks.mockRestore();
            // The restored method stays behind on the document itself, where it would hide the one helpers/popover.ts puts in later.
            Reflect.deleteProperty(document, 'querySelectorAll');
        }
    });

    test('keeps what it knew while the same page loads anew, but takes nothing along to another page', async () => {
        const { result, rerender } = renderHook(({ path }) => useControls(path, null), { initialProps: { path: '/all' } });

        await change(() => query('ul').setAttribute('data-skeleton', ''));
        expect(result.current).toEqual(['search', 'story-dot']);

        rerender({ path: '/all/x7Kp2mQa' });
        expect(result.current).toBeNull();
    });

    test('once the page had a control of its tour, all of them gone means out of sight: what was there still counts', async () => {
        query('ul').innerHTML = '<li><button data-tour="reading-settings">Aa</button></li>';

        const { result } = renderHook(() => useControls('/all/x7Kp2mQa', 'article'));

        await change(() => query('[data-tour="reading-settings"]').style.setProperty('display', 'none'));
        expect(result.current).toEqual(['search', 'reading-settings']);
    });

    test('a page that never had one says so', async () => {
        query('ul').innerHTML = '';

        const { result } = renderHook(() => useControls('/all/x7Kp2mQa', 'article'));

        expect(result.current).toEqual(['search']);
    });

    test('while the reader types, as in the name field in a row’s place, nothing has gone or come', async () => {
        query('ul').insertAdjacentHTML('afterend', '<input aria-label="Name">');

        const { result } = renderHook(() => useControls('/all', 'front-page'));

        query('input').focus();
        await change(() => query('ul').remove());
        expect(result.current).toEqual(['search', 'story-dot']);

        // Looked at again as the field is left.
        await change(() => query('input').blur());
        expect(result.current).toEqual(['search']);
    });
});
