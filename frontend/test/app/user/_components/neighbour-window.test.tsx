// NeighbourWindow: newer, the current article and older in their list, as links that replace history.

import { withDom } from '../../../helpers/dom';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, mock, test } from 'bun:test';
import type { ItemNeighbour } from '@frontpage/shared';
import type { Route } from 'next';
import RealLink from 'next/link';
import type { ComponentProps } from 'react';
import { NeighbourWindow } from '../../../../src/app/user/_components/neighbour-window';

withDom();

// Every Link's props by href; the wrapper still renders the real Link, so other test files see no change.
const linkProps = new Map<string, ComponentProps<typeof RealLink>>();
const OriginalLink = RealLink;

mock.module('next/link', () => ({
    default: (props: ComponentProps<typeof RealLink>) => {
        linkProps.set(String(props.href), props);

        return <OriginalLink {...props} />;
    },
}));

const NOW = new Date().toISOString();
const NEWER: ItemNeighbour = { id: 'n1', title: 'Why grid gaps finally work in email', sortAt: NOW, isRead: false, feed: { id: 'f1', title: 'The Verge', iconUrl: null } };
const OLDER: ItemNeighbour = {
    id: 'o1',
    title: 'A colour system for dark mode that holds up',
    sortAt: NOW,
    isRead: false,
    feed: { id: 'f1', title: 'The Verge', iconUrl: null },
};
const CURRENT = { title: 'Variable fonts are rewriting how we read on screens', sortAt: NOW, isRead: true };

function hrefFor(id: string): Route {
    return `/user/c/design/a/${id}` as Route;
}

function renderWindow(overrides: Partial<ComponentProps<typeof NeighbourWindow>> = {}) {
    return render(
        <NeighbourWindow
            listName="Design"
            color="var(--color-field-lilac)"
            count={23}
            newer={NEWER}
            current={CURRENT}
            older={OLDER}
            hrefFor={hrefFor}
            form="margin"
            {...overrides}
        />,
    );
}

describe('NeighbourWindow', () => {
    test("the heading's rule takes the list's colour, as a list's date heading does", () => {
        renderWindow({ form: 'end' });

        expect(screen.getByRole('heading', { name: /Next in Design/ }).style.borderBottomColor).toBe('var(--color-field-lilac)');
    });

    test("the current row's tint and bar take the list's colour", () => {
        const { container } = renderWindow();

        expect(container.querySelector<HTMLElement>('[aria-current="true"]')?.style.getPropertyValue('--row-field')).toBe('var(--color-field-lilac)');
    });

    // Kept unread from its menu, the article being read leads with the dot as its neighbours do.
    test('Reading now leads with the unread dot only while the article is unread', () => {
        const { container, rerender } = renderWindow();
        const current = () => container.querySelector('[aria-current="true"]')!;

        expect(current().querySelector('.bg-ink.rounded-full')).toBeNull();
        rerender(<NeighbourWindow listName="Design" color="var(--color-field-lilac)" count={23} newer={NEWER} current={{ ...CURRENT, isRead: false }} older={OLDER} hrefFor={hrefFor} form="margin" />);
        expect(current().querySelector('.bg-ink.rounded-full') === null).toBe(false);
    });

    test('three slots: newer, the current row marked Reading now, older', () => {
        renderWindow();

        const region = screen.getByRole('region', { name: /^In Design/ });
        const slots = within(region).getAllByRole('listitem');

        expect(slots).toHaveLength(3);
        expect(within(slots[0]!).getByRole('link').textContent).toContain(NEWER.title);
        expect(slots[1]!.textContent).toContain('Reading now');
        expect(slots[1]!.textContent).toContain(CURRENT.title);
        expect(slots[1]!.getAttribute('aria-current')).toBe('true');
        expect(within(slots[1]!).queryByRole('link')).toBeNull();
        expect(within(slots[2]!).getByRole('link').textContent).toContain(OLDER.title);
    });

    test(`at the newest, the top slot reads "You're at the start of Design."`, () => {
        renderWindow({ newer: null });

        const slots = screen.getAllByRole('listitem');

        expect(slots).toHaveLength(3);
        expect(slots[0]!.textContent).toContain("You're at the start of Design.");
    });

    test(`at the oldest, the bottom slot reads "You've reached the end of Design."`, () => {
        renderWindow({ older: null });

        const slots = screen.getAllByRole('listitem');

        expect(slots).toHaveLength(3);
        expect(slots[2]!.textContent).toContain("You've reached the end of Design.");
    });

    test("an end's slot is an invisible twin of the row it stands for: time and two title lines", () => {
        renderWindow({ newer: null });

        const twin = screen.getAllByRole('listitem')[0]!.querySelector('[aria-hidden="true"].invisible') as HTMLElement;
        const real = screen.getByRole('link', { name: new RegExp(OLDER.title) }).closest('h3') as HTMLElement;

        expect(twin.children).toHaveLength(2);
        expect(twin.lastElementChild!.className).toContain('min-h-[2lh]');

        // A real row stacks over the same twin, its time and title centred together; the title clamps at two lines.
        const row = real.closest('li')!;

        expect(row.className).toContain('grid');
        expect(row.querySelector('[aria-hidden="true"].invisible')).not.toBeNull();
        expect(real.parentElement!.className).toContain('self-center');
        expect(real.querySelector('a')!.className).toContain('line-clamp-2');
    });

    test("in the end form, the end's slot is a twin of the large Next row", () => {
        renderWindow({ form: 'end', older: null });

        // The end form has only the way on, so the end's slot is its one row.
        const twin = screen.getAllByRole('listitem')[0]!.querySelector('[aria-hidden="true"].invisible') as HTMLElement;

        expect(twin.className).toContain('pb-3.5');
        // The tab says "Next in Design", so the row (and its twin) carry no "Next" label of their own.
        expect(twin.textContent).toBe('');
        expect(twin.querySelector('.text-title')!.className).toContain('min-h-[2lh]');
        // The Next row's time line sits under its title with mt-1; the twin's does too, so the heights match.
        expect((twin.lastElementChild as HTMLElement).className).toContain('mt-1');
    });

    test('the Next title is clamped: no `block` beside line-clamp-2, which `.block` would override', () => {
        renderWindow({ form: 'end' });

        const title = screen.getByText(OLDER.title);

        expect(title.className).toContain('line-clamp-2');
        expect(title.className.split(' ')).not.toContain('block');
    });

    test('neighbour rows are links that replace history', () => {
        renderWindow();

        expect(linkProps.get(hrefFor('n1'))?.replace).toBe(true);
        expect(linkProps.get(hrefFor('o1'))?.replace).toBe(true);
    });

    test('only the older (Next) link asks for a full prefetch', () => {
        renderWindow();

        expect(linkProps.get(hrefFor('o1'))?.prefetch).toBe(true);
        expect(linkProps.get(hrefFor('n1'))?.prefetch).toBeUndefined();
    });

    test('end form shows the older one as a large Next row', () => {
        renderWindow({ form: 'end' });

        const next = screen.getByRole('link', { name: `Next, unread: ${OLDER.title}` });

        expect(next.getAttribute('href')).toBe(hrefFor('o1'));
        expect(screen.queryByText('Reading now')).toBeNull();
        expect(linkProps.get(hrefFor('o1'))?.prefetch).toBe(true);
    });

    test('the end form is a region of its own name, apart from the margin one', () => {
        renderWindow({ form: 'end' });

        expect(screen.getByRole('region', { name: 'Next in Design' })).toBeTruthy();
        expect(screen.queryByRole('region', { name: /^In Design/ })).toBeNull();
    });

    test('a step reports the neighbour it goes to', () => {
        const steps: string[] = [];

        renderWindow({ onStep: (id) => steps.push(id) });
        fireEvent.click(screen.getByRole('link', { name: new RegExp(OLDER.title) }));

        expect(steps).toEqual(['o1']);
    });

    test('the end form shows only the way on: the Next row', () => {
        renderWindow({ form: 'end' });

        expect(screen.getAllByRole('listitem')).toHaveLength(1);
        expect(screen.queryByText(NEWER.title)).toBeNull();
    });

    test('the end form at the end of the list shows only the end line', () => {
        renderWindow({ form: 'end', older: null });

        const slots = screen.getAllByRole('listitem');

        expect(slots).toHaveLength(1);
        expect(slots[0]!.textContent).toContain("You've reached the end of Design.");
    });

    test('the Next row is the title, then the time with no direction arrow; its link is still named Next', () => {
        renderWindow({ form: 'end' });

        const row = screen.getAllByRole('listitem')[0]!;
        const title = within(row).getByText(OLDER.title);
        const time = row.querySelector('time')!;

        expect(screen.getByRole('link', { name: `Next, unread: ${OLDER.title}` })).toBeTruthy();
        expect(title.compareDocumentPosition(time) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(time.parentElement!.querySelector('svg')).toBeNull();
    });

    test("the current row's title is clamped to two lines", () => {
        renderWindow();

        const current = screen.getAllByRole('listitem')[1]!;

        expect(within(current).getByText(CURRENT.title).className).toContain('line-clamp-2');
    });

    test("the current row's time line uses ink-2, which holds contrast on the tint", () => {
        renderWindow();

        const line = screen.getAllByRole('listitem')[1]!.querySelector('p')!;

        expect(line.className).toContain('text-ink-2');
        expect(line.className).not.toContain('text-muted');
    });

    test('fadeNeighbours quiets only the neighbour rows, and hover or focus brings them back', () => {
        renderWindow({ fadeNeighbours: true });

        const [newer, current, older] = screen.getAllByRole('listitem');

        // By weight and tone, never opacity, so the live links keep their contrast.
        for (const row of [newer!, older!]) {
            expect(row.className).toContain('[&_h3]:text-muted');
            expect(row.className).toContain('hover:[&_h3]:text-ink-2');
            expect(row.className).toContain('focus-within:[&_h3]:text-ink-2');
            expect(row.className).not.toMatch(/(^|\s)opacity-/);
        }

        expect(current!.className).not.toContain('[&_h3]:text-muted');
    });

    test('the margin window has a date heading and a softer current row', () => {
        renderWindow();

        const [, current] = screen.getAllByRole('listitem');

        expect(screen.getByRole('heading', { level: 2 }).textContent).toContain('In Design');
        expect(current!.className).toContain('window-current');
        expect(within(current!).getByText(CURRENT.title).closest('p')!.className).toContain('font-semibold');
    });

    test('a neighbour shows its read state as list rows do: unread leads with the dot at full weight, read steps back', () => {
        renderWindow({ newer: { ...NEWER, isRead: true } });

        const [newer, , older] = screen.getAllByRole('listitem');
        const readTitle = within(newer!).getByRole('heading', { level: 3 });
        const unreadTitle = within(older!).getByRole('heading', { level: 3 });

        expect(readTitle.className).toContain('font-normal');
        expect(readTitle.className).toContain('text-ink-2');
        expect(readTitle.querySelector('.rounded-full')).toBeNull();
        expect(unreadTitle.className).toContain('font-semibold');
        expect(unreadTitle.querySelector('.rounded-full')).not.toBeNull();
        expect(within(older!).getByRole('link').textContent).toContain('Older, unread: ');
    });

    test('the end window has a date heading with the list size as plain text', () => {
        renderWindow({ form: 'end' });

        // The count is the list's size, so it is never drawn as the sidebar's unread pill.
        expect(screen.getByRole('heading', { level: 2 }).querySelector('.rounded-full')).toBeNull();

        expect(screen.getByRole('heading', { level: 2 }).textContent).toContain('articles');
    });

    test('with no neighbours at all (not in this list) the window is not shown', () => {
        const { container } = renderWindow({ newer: null, older: null });

        expect(container.innerHTML).toBe('');
    });
});
