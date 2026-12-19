// ReaderBars: the wide docked bar once the title scrolls away, and the phone bar on a small scroll up, both inert while
// hidden so the keyboard never reaches an invisible link.

import { withDom } from '../../../helpers/dom';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test';
import { useRef, type ReactNode } from 'react';
import { ReaderBars } from '../../../../src/app/(app)/_components/reader-bars';
import { useReaderBars } from '../../../../src/app/(app)/_hooks/use-reader-bars';
import { restoreGlobals, setGlobal } from '../../../helpers/globals';
import { FakeIntersectionObserver, intersect, resetIntersections } from '../../../helpers/intersection-observer';
import { setMedia } from '../../../helpers/media';

withDom();

const TITLE = 'Variable fonts are rewriting how we read on screens';

function scrollTo(y: number) {
    act(() => {
        Object.defineProperty(window, 'scrollY', { value: y, configurable: true });
        window.dispatchEvent(new Event('scroll'));
    });
}

// The bars as the reader page draws them: its title, and the bars' state from useReaderBars.
function Bars({ backRow = <button type="button">Back to Design</button>, back = <button type="button">Back</button> }: { backRow?: ReactNode; back?: ReactNode }) {
    const titleRef = useRef<HTMLHeadingElement>(null);
    const bars = useReaderBars(titleRef, 'a1');

    return (
        <>
            <h1 ref={titleRef} tabIndex={-1}>{TITLE}</h1>
            <ReaderBars titleRef={titleRef} bars={bars} backRow={backRow} back={back} title={TITLE} controls={<button type="button">Aa controls</button>} />
        </>
    );
}

function renderBars() {
    render(<Bars />);
}

beforeEach(() => setGlobal('IntersectionObserver', FakeIntersectionObserver));

afterEach(() => {
    scrollTo(0);
    setMedia('(width >= 64rem)', false);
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

    // One bar's controls at a time: the other bar holds a placeholder of the same size, hidden from everyone.
    test('the active bar holds Aa and ⋯, the other a placeholder', () => {
        setMedia('(width >= 64rem)', true);
        renderBars();

        const dock = screen.getByRole('navigation', { name: 'Article bar', hidden: true });
        const phone = screen.getByRole('navigation', { name: 'Article', hidden: true });

        expect(within(dock).queryByRole('button', { name: 'Aa controls', hidden: true })).toBeNull();

        act(() => intersect(false));
        expect(within(dock).getByRole('button', { name: 'Aa controls' })).toBeTruthy();
        expect(within(phone).queryByRole('button', { name: 'Aa controls', hidden: true })).toBeNull();
        expect(phone.querySelector('[aria-hidden="true"][inert] .reader-aa')).not.toBeNull();
    });

    test('marks <html> while mounted, so a hidden reader leaves no scroll padding behind', () => {
        const { unmount } = render(<Bars backRow={null} back={null} />);

        expect(document.documentElement.hasAttribute('data-reader-dock')).toBe(true);
        unmount();
        expect(document.documentElement.hasAttribute('data-reader-dock')).toBe(false);
    });

    test('the phone bar is inert until a scroll up', () => {
        renderBars();

        const toTop = within(screen.getByRole('navigation', { name: 'Article', hidden: true })).getByRole('button', { name: /^Back to the top/, hidden: true });

        expect(toTop.closest('[inert]')).not.toBeNull();

        scrollTo(400);
        expect(toTop.closest('[inert]')).not.toBeNull();

        scrollTo(370);
        expect(toTop.closest('[inert]')).toBeNull();
    });

    test('a bar keeps showing while focus is in it, so focus never drops to the page', () => {
        renderBars();

        scrollTo(400);
        scrollTo(370);

        const back = within(screen.getByRole('navigation', { name: 'Article' })).getByRole('button', { name: 'Back' });

        act(() => back.focus());
        scrollTo(600);
        expect(back.closest('[inert]')).toBeNull();
        expect(document.activeElement === back).toBe(true);

        act(() => back.blur());
        expect(back.closest('[inert]')).not.toBeNull();
    });

    // The steps live in the margin and the end's Next row; neither bar repeats them.
    test('neither bar has Newer or Older steps', () => {
        renderBars();

        expect(screen.queryByRole('link', { name: /^(Newer|Older)/, hidden: true })).toBeNull();
    });

    test("the docked bar's title goes back to the top", () => {
        renderBars();

        const dock = within(screen.getByRole('navigation', { name: 'Article bar', hidden: true }));
        const toTop = spyOn(window, 'scrollTo').mockImplementation(() => {});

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

    // The phone bar is 52px tall: the title button takes all of it, so a thumb above or below the text still lands on it.
    test("the bars' title button is as tall as its bar", () => {
        renderBars();

        for (const button of screen.getAllByRole('button', { name: /^Back to the top/, hidden: true }))
            expect(button.className).toContain('self-stretch');

        // Its focus ring is drawn inside, so neither the docked bar's clip nor the header cuts its top edge.
        for (const button of screen.getAllByRole('button', { name: /^Back to the top/, hidden: true }))
            expect(button.className).toContain('focus-visible:-outline-offset-[5px]!');

        // The ring sits 5px in and is 2px wide: 8px of side padding keeps it off the text.
        const [docked, phone] = screen.getAllByRole('button', { name: /^Back to the top/, hidden: true });

        expect(docked!.className).toMatch(/(^|\s)px-2(\s|$)/);
        expect(phone!.className).toMatch(/(^|\s)pl-2(\s|$)/);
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
