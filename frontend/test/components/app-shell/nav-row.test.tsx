// NavRow: a name on one line, the whole one in its tooltip; a broken row's mark after the name, read out and in the
// tooltip; the change marker ("Saved", "Filed", "Added"): a check in the count's place, at its width, the word as its
// tooltip; and the count's slot, kept at 0.

import '../../helpers/navigation';
import { withDom } from '../../helpers/dom';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { NavRow } from '../../../src/components/app-shell/nav-row';
import { readerCategoryHref, readerFeedHref } from '../../../src/lib/routes';

withDom();

function renderRow(health?: { state: 'failing' | 'dead'; label: string }) {
    return render(<NavRow href={readerCategoryHref('design')} label="Design" lead={null} color="" isCurrent={false} count={3} health={health} />);
}

describe('NavRow', () => {
    test('with health, the warning icon shows after the name, its words read out and in the tooltip', () => {
        const { container } = renderRow({ state: 'dead', label: '1 feed needs attention' });
        const link = screen.getByRole('link', { name: /^Design ?, 1 feed needs attention/ });
        const mark = container.querySelector('[data-health]');

        expect(mark?.getAttribute('data-health')).toBe('dead');
        expect(mark?.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
        expect(mark?.parentElement?.querySelector('.sr-only')?.textContent).toBe(', 1 feed needs attention');
        expect(link.getAttribute('title')).toBe('Design · 1 feed needs attention');
    });

    test('the mark sits between the name and the count, beside the name', () => {
        const { container } = renderRow({ state: 'failing', label: 'Can’t reach' });
        const mark = container.querySelector('[data-health]');
        const nameAndMark = mark?.closest('.flex-none')?.parentElement;

        expect(nameAndMark?.firstElementChild?.textContent).toBe('Design');
        expect(nameAndMark?.nextElementSibling?.querySelector('.sr-only')?.textContent).toBe('3 unread');
    });

    test('a long name keeps to one line, cut with …, the whole name in the tooltip and the accessible name', () => {
        const name = 'NN/g latest articles and announcements from the Nielsen Norman Group';

        render(<NavRow href={readerFeedHref('f-nng')} label={name} lead={null} color="" isCurrent={false} />);

        const link = screen.getByRole('link', { name });

        expect(link.getAttribute('title')).toBe(name);
        expect(within(link).getByText(name).className.split(' ')).toContain('truncate');
        // By the name's own direction: a Hebrew or Arabic one is cut at its end too.
        expect(within(link).getByText(name).dir).toBe('auto');
    });

    test('without health there is no mark, and the tooltip is the name', () => {
        const { container } = renderRow();

        expect(container.querySelector('[data-health]')).toBeNull();
        expect(screen.getByRole('link', { name: /^Design/ }).getAttribute('title')).toBe('Design');
    });
});

function row(props: { count?: number; saved?: string }) {
    render(<NavRow href={readerFeedHref('f-nng')} label="NN/g latest articles and announcements" lead={null} color="var(--color-field-sky)" isCurrent={false} {...props} />);

    return screen.getByRole('link');
}

describe('NavRow change marker', () => {
    test('with a count: the check sits over the count, which keeps its place but is hidden', () => {
        const link = row({ count: 20, saved: 'Added' });
        const check = link.querySelector('[title="Added"]');

        expect(check?.querySelector('svg')).toBeTruthy();
        expect(check?.parentElement?.textContent).toContain('20');
        expect(check?.parentElement?.querySelector('.invisible')?.textContent).toContain('20');
        expect(link.querySelector('.sr-only')?.textContent).toBe('20 unread');
        expect(link.textContent).not.toContain('Added');
    });

    test('without a count: the check takes the empty slot at the row end', () => {
        const link = row({ saved: 'Filed' });

        expect(link.querySelector('[title="Filed"] svg')).toBeTruthy();
        expect(link.textContent).not.toContain('Filed');
    });

    test('without a change: the count shows as usual, and no check', () => {
        const link = row({ count: 20 });

        expect(link.querySelector('[title]:not([title="NN/g latest articles and announcements"])')).toBeNull();
        expect(link.querySelector('.invisible')).toBeNull();
    });
});

// What follows the name and its mark: the count, or the slot kept in its place.
function afterName(link: HTMLElement): Element | null {
    return within(link).getByText('NN/g latest articles and announcements').parentElement?.nextElementSibling ?? null;
}

describe('NavRow count slot', () => {
    test("at 0 the count's slot stays, empty, so stacked under the name the row keeps the count's line", () => {
        const slot = afterName(row({ count: 0 }));

        expect(slot).toBeTruthy();
        expect(slot?.textContent).toBe('');
        expect(slot?.getAttribute('aria-hidden')).toBe('true');
    });

    test('a row with no count has no slot', () => {
        expect(afterName(row({}))).toBeNull();
    });
});
