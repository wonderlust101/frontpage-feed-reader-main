// How a drag ends: what a pickup switches on (every click on the page blocked, Escape kept for the drag) goes with it,
// also when dnd-kit never hears the end.

import '../../../helpers/navigation';
import { withDom } from '../../../helpers/dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import type { Route } from 'next';
import type { ShellCategory } from '../../../../src/components/app-shell/nav-entries';
import { ArrangeKitContext, type Arrange } from '../../../../src/components/app-shell/arrange/arrange-kit';
import { DRAG_KIT } from '../../../../src/components/app-shell/arrange/drag-kit';
import { CategoryList } from '../../../../src/components/app-shell/category-list/category-list';
import { setGlobal } from '../../../helpers/globals';

withDom();

const CATEGORIES = [
    { href: '/category/design' as Route, name: 'Design', color: '' },
    { href: '/category/film' as Route, name: 'Film', color: '' },
] satisfies ShellCategory[];

const wait = (ms: number) => new Promise((resolve) => {
    setTimeout(resolve, ms);
});

function mouse(target: EventTarget, type: string, y: number) {
    target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: 20, clientY: y }));
}

// React draws by its own scheduler here, as in a browser: act() would draw the pickup before the release.
function drawList() {
    const moves: string[] = [];
    const arrange: Arrange = { pinned: true, categories: true, onMove: (row) => moves.push(row.name), onDropFeed() {}, onPin() {}, onUnpin() {} };
    let presses = 0;

    render(
        <ArrangeKitContext value={DRAG_KIT}>
            <CategoryList homeHref={'/all' as Route} categories={CATEGORIES} currentHref={null} action={null} arrange={arrange} />
            <button type="button" onClick={() => presses++}>Elsewhere</button>
        </ArrangeKitContext>,
    );
    setGlobal('IS_REACT_ACT_ENVIRONMENT', false);

    return {
        moves,
        isPageWorking: () => {
            const before = presses;
            const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });

            screen.getByRole('button', { name: 'Elsewhere' }).dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
            document.body.dispatchEvent(escape);

            return presses === before + 1 && !escape.defaultPrevented && document.querySelector('[data-dragging]') === null;
        },
    };
}

describe('a drag', () => {
    test.each([
        ['let go before its pickup is drawn', 0],
        ['let go after it is drawn', 60],
    ])('%s leaves the page working, twice over', async (_when, drawnMs) => {
        const { isPageWorking, moves } = drawList();
        const link = screen.getByRole('link', { name: /Design/ });

        for (let press = 0; press < 2; press++) {
            mouse(link, 'mousedown', 20);
            mouse(document, 'mousemove', 30);

            if (drawnMs > 0)
                await wait(drawnMs);

            mouse(document, 'pointerup', 30);
            mouse(document, 'mouseup', 30);
            await wait(120);

            expect(isPageWorking()).toBe(true);
        }

        expect(moves).toEqual([]);
    });

    test('blocks the page only while it lasts', async () => {
        const { isPageWorking } = drawList();

        mouse(screen.getByRole('link', { name: /Design/ }), 'mousedown', 20);
        mouse(document, 'mousemove', 30);
        await wait(60);
        expect(isPageWorking()).toBe(false);

        mouse(document, 'pointerup', 30);
        mouse(document, 'mouseup', 30);
        await wait(120);
        expect(isPageWorking()).toBe(true);
    });
});
