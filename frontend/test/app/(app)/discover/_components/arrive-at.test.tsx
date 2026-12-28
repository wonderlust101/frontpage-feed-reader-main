// Arriving at one feed or one category of Discover by its address, and coming back from an article opened there.

import '../../../../helpers/popover';
import { withDom } from '../../../../helpers/dom';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import type { Route } from 'next';
import Link from 'next/link';
import { useEffect } from 'react';
import { ArriveAt } from '../../../../../src/app/(app)/discover/_components/arrive-at';
import { WatchedMoods } from '../../../../../src/app/(app)/discover/_components/watched-moods';
import { useReaderNavStore } from '../../../../../src/app/(app)/_lib/reader-nav-store';
import { useDiscoverStore } from '../../../../../src/features/discover/discover-store';
import { restoreGlobals, setGlobal } from '../../../../helpers/globals';
import { FakeIntersectionObserver, resetIntersections } from '../../../../helpers/intersection-observer';
import { search } from '../../../../helpers/navigation';
import { ReaderScreen } from '../../../../helpers/reader';

withDom();

let stores: { discover: ReturnType<typeof useDiscoverStore>; nav: ReturnType<typeof useReaderNavStore> };
let scrolls: string[];
// How far down the window the story's title is, as the page is drawn.
let titleTop = 0;
let isCardShown = false;

const STORY = '/discover/minimalist-baker/x7Kp2mQa' as Route;

const originalScroll = Element.prototype.scrollIntoView;
const originalScrollBy = window.scrollBy;
const originalVisibility = Element.prototype.checkVisibility;

beforeEach(() => {
    scrolls = [];
    titleTop = 0;
    // The style sheet's work: a card is folded away until its category is open.
    Element.prototype.checkVisibility = () => isCardShown || stores.discover.getState().unfolded.length > 0;
    isCardShown = false;
    setGlobal('IntersectionObserver', FakeIntersectionObserver);
    Element.prototype.scrollIntoView = function (this: Element, options?: ScrollIntoViewOptions) {
        scrolls.push(this.id || (this as HTMLElement).dataset.feed || `${this.textContent} ${options?.inline}`);
    };
    window.scrollBy = ((_x: number, y: number) => void scrolls.push(`by ${y}`)) as typeof window.scrollBy;
});

afterEach(() => {
    search.params = new URLSearchParams();
    window.history.replaceState(null, '', '/');
    Element.prototype.scrollIntoView = originalScroll;
    window.scrollBy = originalScrollBy;
    Element.prototype.checkVisibility = originalVisibility;
    resetIntersections();
    restoreGlobals();
});

function Stores() {
    const discover = useDiscoverStore();
    const nav = useReaderNavStore();

    useEffect(() => {
        stores = { discover, nav };
    });

    return null;
}

function placeTitle(link: HTMLElement | null) {
    if (link)
        link.getBoundingClientRect = () => ({ top: titleTop }) as DOMRect;
}

function Page({ isShown = true }: { isShown?: boolean }) {
    return (
        <ReaderScreen>
            <Stores />
            {isShown && (
                <WatchedMoods>
                    <section id="science" className="discover-panel"><h3 tabIndex={-1}>Science</h3></section>
                    <section id="food-cooking" className="discover-panel">
                        <h3 tabIndex={-1}>Food &amp; Cooking</h3>
                        <article data-feed="minimalist-baker">
                            <Link href={STORY} tabIndex={-1} aria-hidden="true" data-testid="photo">Photo</Link>
                            <Link href={STORY} ref={placeTitle}>One Bowl Cookies</Link>
                            <a href="https://minimalistbaker.com" target="_blank" rel="noreferrer">Its Site</a>
                            <div className="discover-follow"><button type="button">Follow</button></div>
                        </article>
                    </section>
                    <ArriveAt />
                </WatchedMoods>
            )}
        </ReaderScreen>
    );
}

// Opens the page at this address, and lets the frame go by in which it scrolls.
async function arrive(address: string) {
    window.history.replaceState(null, '', address);
    search.params = new URLSearchParams(window.location.search);

    const page = render(<Page isShown={false} />);

    // happy-dom lets a closed dialog's button take the focus as the screen mounts.
    (document.activeElement as HTMLElement).blur();
    page.rerender(<Page />);
    await frame();

    return page;
}

const frame = () => act(() => new Promise<void>((resolve) => void requestAnimationFrame(() => resolve())));
const address = () => window.location.pathname + window.location.search + window.location.hash;

describe('ArriveAt', () => {
    test('a feed\'s address unfolds its category, brings the card to the middle, focuses Follow and is cleaned', async () => {
        await arrive('/discover?feed=minimalist-baker');

        expect(stores.discover.getState().unfolded).toEqual(['food-cooking']);
        expect(stores.discover.getState().current[0]).toBe('food-cooking');
        expect(scrolls).toEqual(['minimalist-baker']);
        expect(document.activeElement?.textContent).toBe('Follow');
        expect(address()).toBe('/discover');
    });

    test('a category that is open already stays open', async () => {
        const page = await arrive('/discover');

        act(() => stores.discover.getState().actions.toggle('food-cooking'));
        window.history.replaceState(null, '', '/discover?feed=minimalist-baker');
        search.params = new URLSearchParams(window.location.search);
        page.rerender(<Page />);
        await frame();

        expect(stores.discover.getState().unfolded).toEqual(['food-cooking']);
        expect(document.activeElement?.textContent).toBe('Follow');
    });

    test('a feed that shows already leaves its category folded', async () => {
        isCardShown = true;
        await arrive('/discover?feed=minimalist-baker');

        expect(stores.discover.getState().unfolded).toEqual([]);
        expect(document.activeElement?.textContent).toBe('Follow');
    });

    test.each(['/discover?feed=nobody-knows-it', '/discover#knitting', '/discover'])('%s does nothing', async (unknown) => {
        await arrive(unknown);

        expect([stores.discover.getState().unfolded.length, scrolls.length]).toEqual([0, 0]);
        expect(document.activeElement).toBe(document.body);
        expect(address()).toBe('/discover');
    });

    test('a category\'s address lands on it, with the focus on its name', async () => {
        await arrive('/discover#science');

        expect(scrolls).toEqual(['science']);
        expect(document.activeElement?.textContent).toBe('Science');
        expect(stores.discover.getState().current[0]).toBe('science');
        expect(address()).toBe('/discover');
    });
});

describe('a category asked for in the address (See More in Add Feed)', () => {
    test('takes the focus from the button that had it, cleans the address, and works a second time', async () => {
        const page = await arrive('/discover');

        for (let round = 0; round < 2; round++) {
            screen.getByRole('button', { name: 'Follow' }).focus();
            window.history.replaceState(null, '', '/discover?category=science');
            search.params = new URLSearchParams(window.location.search);
            page.rerender(<Page />);
            await frame();

            expect(document.activeElement?.textContent).toBe('Science');
            expect(address()).toBe('/discover');
            search.params = new URLSearchParams();
            page.rerender(<Page />);
        }

        expect(scrolls).toEqual(['science', 'science']);
    });
});

describe('coming back from an article', () => {
    test('the reading page is told that it was opened from Discover', async () => {
        await arrive('/discover');
        fireEvent.click(screen.getByText('One Bowl Cookies'));

        expect(stores.nav.getState().openedFrom).toEqual({ href: '/discover', shortId: 'x7Kp2mQa' });
    });

    test('not for a new tab, nor for the feed\'s own site', async () => {
        await arrive('/discover');
        fireEvent.click(screen.getByText('One Bowl Cookies'), { ctrlKey: true });
        fireEvent.click(screen.getByText('Its Site'));

        expect(stores.nav.getState().openedFrom).toBeNull();
    });

    test('the title it was opened from gets the focus, where it stood, its swiped row too, also after other articles', async () => {
        titleTop = 300;

        const page = await arrive('/discover');

        // Its photo opens it too.
        fireEvent.click(screen.getByTestId('photo'));
        page.rerender(<Page isShown={false} />);
        (document.activeElement as HTMLElement).blur();
        act(() => stores.nav.getState().setReturnTo('another1'));
        titleTop = 1200;
        page.rerender(<Page />);
        await frame();

        expect(document.activeElement?.textContent).toBe('One Bowl Cookies');
        expect(scrolls).toEqual(['One Bowl Cookies center', 'by 900']);
        expect(stores.nav.getState().returnTo).toBeNull();
    });

    test('an article of the front page doesn\'t bring the old place back', async () => {
        const page = await arrive('/discover');

        fireEvent.click(screen.getByText('One Bowl Cookies'));
        page.rerender(<Page isShown={false} />);
        act(() => {
            stores.nav.getState().setOpenedFrom({ href: '/all', shortId: 'another1' });
            stores.nav.getState().setReturnTo('another1');
        });
        page.rerender(<Page />);
        await frame();

        expect(scrolls).toEqual([]);
    });

    test('arriving at a feed from that article leaves the old place alone', async () => {
        const page = await arrive('/discover');

        fireEvent.click(screen.getByText('One Bowl Cookies'));
        page.rerender(<Page isShown={false} />);
        act(() => stores.nav.getState().setReturnTo('x7Kp2mQa'));
        window.history.replaceState(null, '', '/discover?feed=minimalist-baker');
        search.params = new URLSearchParams(window.location.search);
        page.rerender(<Page />);
        await frame();
        // The address is clean now, and Next says so.
        search.params = new URLSearchParams();
        page.rerender(<Page />);
        await frame();

        expect(scrolls).toEqual(['minimalist-baker']);
        expect(document.activeElement?.textContent).toBe('Follow');
    });
});
