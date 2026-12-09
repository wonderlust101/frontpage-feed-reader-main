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
const NEWER: ItemNeighbour = { id: 'n1', title: 'Why grid gaps finally work in email', sortAt: NOW, feed: { id: 'f1', title: 'The Verge', iconUrl: null } };
const OLDER: ItemNeighbour = { id: 'o1', title: 'A colour system for dark mode that holds up', sortAt: NOW, feed: { id: 'f1', title: 'The Verge', iconUrl: null } };
const CURRENT = { title: 'Variable fonts are rewriting how we read on screens', sortAt: NOW };

function hrefFor(id: string): Route {
    return `/user/c/design/a/${id}` as Route;
}

function renderWindow(overrides: Partial<ComponentProps<typeof NeighbourWindow>> = {}) {
    return render(
        <NeighbourWindow listName="Design" color="var(--color-field-coral)" count={23} newer={NEWER} current={CURRENT} older={OLDER} hrefFor={hrefFor} form="margin" {...overrides} />,
    );
}

describe('NeighbourWindow', () => {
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

        const next = screen.getByRole('link', { name: new RegExp(`^Next ${OLDER.title}`) });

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

    test('with no neighbours at all (not in this list) the window is not shown', () => {
        const { container } = renderWindow({ newer: null, older: null });

        expect(container.innerHTML).toBe('');
    });
});
