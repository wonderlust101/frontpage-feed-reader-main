// ReaderBars: the wide docked bar once the title scrolls away, and the phone bar on a small scroll up, both inert while
// hidden so the keyboard never reaches an invisible link.

import { withDom } from '../../../helpers/dom';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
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

function renderBars(onStep = mock()) {
    const titleRef = createRef<HTMLHeadingElement>();

    render(
        <>
            <h1 ref={titleRef}>{TITLE}</h1>
            <ReaderBars
                titleRef={titleRef}
                backRow={<button type="button">Back to Design</button>}
                back={<button type="button">Back</button>}
                title={TITLE}
                readingMinutes={6}
                newer={NEWER}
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
        expect(dockTitle.closest('.reader-dock')?.textContent).toContain('6 min read');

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
                readingMinutes={6}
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

        expect(screen.getByRole('link', { name: `Newer: ${NEWER.title}`, hidden: true }).getAttribute('href')).toBe(hrefFor('n1'));
        expect(screen.getByRole('link', { name: `Older: ${OLDER.title}`, hidden: true }).getAttribute('href')).toBe(hrefFor('o1'));
    });

    test('the phone bar is inert until a scroll up, and a plain click on a neighbour is a step', () => {
        const onStep = renderBars();
        const older = screen.getByRole('link', { name: /^Older/, hidden: true });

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

        const older = screen.getByRole('link', { name: /^Older/ });

        act(() => older.focus());
        scrollTo(600);
        expect(older.closest('[inert]')).toBeNull();
        expect(document.activeElement).toBe(older);

        act(() => older.blur());
        expect(older.closest('[inert]')).not.toBeNull();
    });

    test('the docked bar is one labelled nav', () => {
        renderBars();
        act(() => intersect(false));

        expect(screen.getByRole('navigation', { name: 'Article bar' }).textContent).toContain(TITLE);
    });

    // Both bars are shell: data-chrome takes them out of <main>'s wide-screen text scale.
    test('both bars opt out of the wide-screen text scale', () => {
        renderBars();

        expect(screen.getByRole('navigation', { name: 'Article bar', hidden: true }).hasAttribute('data-chrome')).toBe(true);
        expect(screen.getByRole('navigation', { name: 'Article', hidden: true }).hasAttribute('data-chrome')).toBe(true);
    });
});
