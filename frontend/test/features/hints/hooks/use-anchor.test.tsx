// What the bubble hears about its control: which one counts, whether it can be pointed at, and nothing more once it's gone.

import '../../../helpers/popover';
import { withDom } from '../../../helpers/dom';
import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { useAnchor, type Anchor } from '../../../../src/features/hints/hooks/use-anchor';
import { restoreGlobals, setGlobal } from '../../../helpers/globals';
import { FakeIntersectionObserver, resetIntersections } from '../../../helpers/intersection-observer';

withDom();

class FakeResizeObserver {
    static made: FakeResizeObserver[] = [];
    readonly targets = new Set<Element>();

    constructor(readonly callback: () => void) {
        FakeResizeObserver.made.push(this);
    }

    observe(target: Element) {
        this.targets.add(target);
    }

    unobserve(target: Element) {
        this.targets.delete(target);
    }

    disconnect() {
        this.targets.clear();
    }
}

const query = (selector: string) => document.querySelector<HTMLElement>(selector)!;

let page: HTMLElement;
let heard: Anchor[];
// What lies at the middle of the control, topmost first.
let under: Element[];

const last = () => heard.at(-1);

function watch(target: string | null = 'search') {
    return renderHook(() => useAnchor({ current: query('#bubble') }, { id: 'step-1', target }, (anchor) => heard.push(anchor)));
}

function resized(element: Element) {
    FakeResizeObserver.made.filter((observer) => observer.targets.has(element)).forEach((observer) => observer.callback());
}

beforeEach(() => {
    heard = [];
    page = document.createElement('div');
    page.innerHTML = `
        <header><button data-tour="search">Search</button></header>
        <main>
            <article><h3><a href="/all">A headline</a></h3><i data-tour="dot"></i></article>
            <button data-tour="menu" style="display: none">Hidden</button>
            <button data-tour="menu" id="shown">Shown</button>
        </main>
        <div popover="auto" id="a-menu"></div>
        <dialog id="a-dialog"><input data-tour="address"></dialog>
        <div popover="manual" id="layer"><span id="bubble"></span></div>`;
    document.body.append(page);
    query('#layer').showPopover();
    under = [query('header button')];
    Object.assign(document, { elementsFromPoint: () => under });
    setGlobal('IntersectionObserver', FakeIntersectionObserver);
    setGlobal('ResizeObserver', FakeResizeObserver);
});

afterEach(() => {
    page.remove();
    Reflect.deleteProperty(document, 'elementsFromPoint');
    restoreGlobals();
    resetIntersections();
    FakeResizeObserver.made = [];
});

describe('the control', () => {
    test('is the first visible one with that name', () => {
        under = [query('#shown')];
        watch('menu');

        expect(last()).toEqual({ control: query('#shown'), sight: 'clear' });
    });

    test('is found again when the one before it goes, as with another layout', () => {
        under = [query('#shown')];
        watch('menu');

        const gone = query('#shown');
        const next = document.createElement('button');

        next.dataset.tour = 'menu';
        gone.replaceWith(next);
        under = [next];
        resized(gone);

        expect(last()).toEqual({ control: next, sight: 'clear' });
    });

    test('is not one drawn for screen readers only: 1px, or in a box of 1px', () => {
        const next = document.createElement('div');

        next.innerHTML = '<span><i data-tour="row-dot"></i></span><i data-tour="row-dot"></i><i data-tour="row-dot"></i>';
        query('main').append(next);

        const [boxed, tiny, seen] = next.querySelectorAll<HTMLElement>('i');

        Object.defineProperty(boxed!.parentElement, 'offsetWidth', { value: 1 });
        Object.defineProperty(tiny, 'offsetWidth', { value: 1 });
        under = [seen!];
        watch('row-dot');

        expect(last()?.control === seen).toBe(true);
    });

    test('is found when it appears later', async () => {
        watch('tick-box');

        const next = document.createElement('input');

        next.dataset.tour = 'tick-box';
        under = [next];
        query('main').append(next);
        await Bun.sleep(0);

        // Not toEqual: a failed one prints the whole window.
        expect(last()?.control === next).toBe(true);
    });

    test('is away when there is none', () => {
        watch('nothing-here');

        expect(last()).toEqual({ control: null, sight: 'away' });
    });
});

describe('whether it can be pointed at', () => {
    test('is away under a bar, or scrolled off the screen', () => {
        under = [query('header')];
        watch('dot');
        expect(last()?.sight).toBe('away');

        under = [];
        window.dispatchEvent(new Event('scroll'));
        expect(last()?.sight).toBe('away');
    });

    test("is clear under its own story's link, which covers the whole row, and under the bubble itself", () => {
        under = [query('#bubble'), query('article a')];
        watch('dot');

        expect(last()?.sight).toBe('clear');
    });

    test('is aside while a menu or a dialog is open, and clear after', async () => {
        watch();

        query('#a-menu').showPopover();
        expect(last()?.sight).toBe('aside');
        query('#a-menu').hidePopover();
        expect(last()?.sight).toBe('clear');

        query('#a-dialog').setAttribute('open', '');
        await Bun.sleep(0);
        expect(last()?.sight).toBe('aside');

        // A dialog that is taken off the page says nothing: its size does.
        const dialog = query('#a-dialog');

        dialog.remove();
        resized(dialog);
        expect(last()?.sight).toBe('clear');
    });

    test('is clear in the open dialog that holds it', () => {
        query('#a-dialog').setAttribute('open', '');
        under = [query('input')];
        watch('address');

        expect(last()).toEqual({ control: query('input'), sight: 'clear' });
    });

    test('is clear without a control when the bubble points at nothing, but still steps aside', () => {
        watch(null);
        expect(last()).toEqual({ control: null, sight: 'clear' });

        query('#a-menu').showPopover();
        expect(last()?.sight).toBe('aside');
    });
});

describe('watching', () => {
    test('asks again after a scroll, a resize, a new size and a move nothing else tells of', () => {
        watch();

        const calls = () => heard.length;
        let before = calls();

        for (const change of [
            () => query('main').dispatchEvent(new Event('scroll')),
            () => window.dispatchEvent(new Event('resize')),
            () => resized(query('header button')),
            () => resized(query('#bubble')),
            () => resized(document.body),
            () => tellPlace(40),
        ]) {
            change();
            expect(calls()).toBeGreaterThan(before);
            before = calls();
        }

        // What a new observer says at once: it is where it was.
        tellPlace(0);
        expect(calls()).toBe(before);
    });

    test('stops everything when the bubble goes', () => {
        const { unmount } = watch();
        const before = heard.length;

        unmount();
        window.dispatchEvent(new Event('scroll'));
        window.dispatchEvent(new Event('resize'));
        query('#a-menu').showPopover();

        expect(heard).toHaveLength(before);
        expect(FakeResizeObserver.made.every((observer) => observer.targets.size === 0)).toBe(true);
        expect(FakeIntersectionObserver.made.some((observer) => observer.isConnected)).toBe(false);
    });
});

// The control is now `by` pixels from where it was (happy-dom has everything at 0).
function tellPlace(by: number) {
    for (const observer of FakeIntersectionObserver.made.filter((made) => made.isConnected))
        observer.callback([{ boundingClientRect: new DOMRect(by, 0, 0, 0) } as IntersectionObserverEntry], observer as unknown as IntersectionObserver);
}
