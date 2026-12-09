// ReaderBars: the wide docked bar once the title scrolls away, and the phone bar on a small scroll up, both inert while
// hidden so the keyboard never reaches an invisible link.

import { withDom } from '../../../helpers/dom';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, mock, spyOn, test } from 'bun:test';
import type { ItemNeighbour } from '@frontpage/shared';
import type { Route } from 'next';
import { createRef } from 'react';
import { ReaderBars } from '../../../../src/app/user/_components/reader-bars';
import { restoreGlobals, setGlobal } from '../../../helpers/globals';
import { FakeIntersectionObserver, intersect, resetIntersections } from '../../../helpers/intersection-observer';

withDom();

const NOW = new Date().toISOString();
const NEWER: ItemNeighbour = { id: 'n1', title: 'Why grid gaps finally work in email', sortAt: NOW, feed: { id: 'f1', title: 'The Verge', iconUrl: null } };
const OLDER: ItemNeighbour = { id: 'o1', title: 'A colour system for dark mode that holds up', sortAt: NOW, feed: { id: 'f1', title: 'The Verge', iconUrl: null } };
const TITLE = 'Variable fonts are rewriting how we read on screens';

function hrefFor(id: string): Route {
    return `/user/c/design/a/${id}` as Route;
}

function scrollTo(y: number) {
    act(() => {
        Object.defineProperty(window, 'scrollY', { value: y, configurable: true });
        window.dispatchEvent(new Event('scroll'));
    });
}

function renderBars(onStep = mock(), newer: typeof NEWER | null = NEWER) {
    const titleRef = createRef<HTMLHeadingElement>();

    render(
        <>
            <h1 ref={titleRef} tabIndex={-1}>{TITLE}</h1>
            <ReaderBars
                titleRef={titleRef}
                backRow={<button type="button">Back to Design</button>}
                back={<button type="button">Back</button>}
                title={TITLE}
                newer={newer}
                older={OLDER}
                hrefFor={hrefFor}
                onStep={onStep}
            />
        </>,
    );

    return onStep;
}

beforeEach(() => setGlobal('IntersectionObserver', FakeIntersectionObserver));

afterEach(() => {
    scrollTo(0);
    resetIntersections();
    restoreGlobals();
});

describe('ReaderBars', () => {
    test('the docked bar is inert until the title scrolls away', () => {
        renderBars();

        const dockTitle = screen.getByText(TITLE, { selector: '.reader-dock *' });

        expect(dockTitle.closest('[inert]')).not.toBeNull();

        act(() => intersect(false));
        expect(dockTitle.closest('[inert]')).toBeNull();
        // The margin's facts carry the reading time; the bar doesn't repeat it.
        expect(dockTitle.closest('.reader-dock')?.textContent).not.toContain('min read');

        act(() => intersect(true));
        expect(dockTitle.closest('[inert]')).not.toBeNull();
    });

    test('marks <html> while mounted, so a hidden reader leaves no scroll padding behind', () => {
        const { unmount } = render(
            <ReaderBars
                titleRef={createRef()}
                backRow={null}
                back={null}
                title={TITLE}
                newer={null}
                older={null}
                hrefFor={hrefFor}
                onStep={mock()}
            />,
        );

        expect(document.documentElement.hasAttribute('data-reader-dock')).toBe(true);
        unmount();
        expect(document.documentElement.hasAttribute('data-reader-dock')).toBe(false);
    });

    test(`phone bar buttons are named with the neighbours' titles`, () => {
        renderBars();

        const phone = within(screen.getByRole('navigation', { name: 'Article', hidden: true }));

        expect(phone.getByRole('link', { name: `Newer: ${NEWER.title}`, hidden: true }).getAttribute('href')).toBe(hrefFor('n1'));
        expect(phone.getByRole('link', { name: `Older: ${OLDER.title}`, hidden: true }).getAttribute('href')).toBe(hrefFor('o1'));
    });

    test('the phone bar is inert until a scroll up, and a plain click on a neighbour is a step', () => {
        const onStep = renderBars();
        const older = within(screen.getByRole('navigation', { name: 'Article', hidden: true })).getByRole('link', { name: /^Older/, hidden: true });

        expect(older.closest('[inert]')).not.toBeNull();

        scrollTo(400);
        expect(older.closest('[inert]')).not.toBeNull();

        scrollTo(370);
        expect(older.closest('[inert]')).toBeNull();

        fireEvent.click(older, { ctrlKey: true });
        expect(onStep).not.toHaveBeenCalled();

        fireEvent.click(older);
        expect(onStep).toHaveBeenCalledWith('o1');
    });

    test('a bar keeps showing while focus is in it, so focus never drops to the page', () => {
        renderBars();

        scrollTo(400);
        scrollTo(370);

        const older = within(screen.getByRole('navigation', { name: 'Article' })).getByRole('link', { name: /^Older/ });

        act(() => older.focus());
        scrollTo(600);
        expect(older.closest('[inert]')).toBeNull();
        expect(document.activeElement).toBe(older);

        act(() => older.blur());
        expect(older.closest('[inert]')).not.toBeNull();
    });

    test("at the newest, the phone bar's dimmed Newer says why to a screen reader", () => {
        renderBars(mock(), null);

        const phone = screen.getByRole('navigation', { name: 'Article', hidden: true });

        expect(phone.textContent).toContain('This is the newest article.');
        expect(phone.querySelector('[aria-hidden="true"].opacity-50')).toBeNull();
    });

    // Where the margin is folded (about 1024-1400px) the docked bar is the only way to the newer article.
    test('the docked bar offers Newer and Older steps, and its title goes back to the top', () => {
        const onStep = renderBars();
        const dock = within(screen.getByRole('navigation', { name: 'Article bar', hidden: true }));
        const toTop = spyOn(window, 'scrollTo').mockImplementation(() => {});

        expect(dock.getByRole('link', { name: `Newer: ${NEWER.title}`, hidden: true }).getAttribute('href')).toBe(hrefFor('n1'));
        fireEvent.click(dock.getByRole('link', { name: `Older: ${OLDER.title}`, hidden: true }));
        expect(onStep).toHaveBeenCalledWith('o1');

        fireEvent.click(dock.getByRole('button', { name: `Back to the top: ${TITLE}`, hidden: true }));
        expect(toTop).toHaveBeenCalledWith({ top: 0 });
        expect(document.activeElement === screen.getByRole('heading', { level: 1 })).toBe(true);
        toTop.mockRestore();
    });

    test('the phone bar carries the title as a button back to the top', () => {
        renderBars();

        const phone = within(screen.getByRole('navigation', { name: 'Article', hidden: true }));
        const toTop = spyOn(window, 'scrollTo').mockImplementation(() => {});

        fireEvent.click(phone.getByRole('button', { name: `Back to the top: ${TITLE}`, hidden: true }));
        expect(toTop).toHaveBeenCalledWith({ top: 0 });
        toTop.mockRestore();
    });

    test('the docked bar is one labelled nav', () => {
        renderBars();
        act(() => intersect(false));

        expect(screen.getByRole('navigation', { name: 'Article bar' }).textContent).toContain(TITLE);
    });
    // The fill is ink: an ink track (rule is ink) hid it. The skeleton tint stays soft even in high contrast.
    test("the progress line's track is the soft tint, so the ink fill shows", () => {
        renderBars();

        const fill = document.querySelector('.reading-progress')!;

        expect(fill.parentElement!.className).toContain('bg-skeleton');
        expect(fill.parentElement!.className).not.toContain('bg-rule');
        expect(fill.className).toContain('forced-colors:bg-[CanvasText]');
    });

    test('both bars carry the progress line', () => {
        renderBars();

        const docked = screen.getByRole('navigation', { name: 'Article bar', hidden: true });

        expect(docked.querySelector('.reading-progress')).not.toBeNull();
        expect(document.querySelectorAll('.reading-progress')).toHaveLength(2);
    });

    // The page's Back row sits at the page frame's left edge; the docked bar lays its row on the same frame, so Back
    // stays where it was when the bar takes over, at every width (the frame is centred on very wide screens).
    test("the docked bar's row sits on the reader page's frame", () => {
        renderBars();

        const bar = screen.getByRole('navigation', { name: 'Article bar', hidden: true });
        const frame = bar.firstElementChild!.firstElementChild as HTMLElement;

        expect(frame.className).toContain('max-w-page');
        expect(frame.className).toContain('px-gutter');
        expect(frame.className).toContain('flex');
        expect(bar.querySelector('.reader-text')).toBeNull();
        expect(bar.className).not.toContain('px-6');
    });
});
