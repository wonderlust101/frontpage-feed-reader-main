// DayFolder: a region named by its tab, with the count and the spine in the page colour.

import { withDom } from '../../../helpers/dom';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { DayFolder } from '../../../../src/features/items/components/day-folder';
import type { DayGroup } from '../../../../src/features/items/day-groups';

withDom();

const TODAY: DayGroup = { key: 'today', kind: 'today', label: 'Today', range: 'Friday, Dec 4', items: [] };
const LEMON = 'var(--color-field-lemon)';

function renderFolder(countLabel = '4 shown', spokenCount = '4 shown') {
    return render(
        <DayFolder group={TODAY} color={LEMON} isToday countLabel={countLabel} spokenCount={spokenCount}>
            <li>An article</li>
        </DayFolder>,
    );
}

describe('DayFolder', () => {
    test('is a region named by its heading', () => {
        renderFolder();

        const region = screen.getByRole('region', { name: /^Today/ });

        expect(within(region).getByRole('heading', { level: 2 }).textContent).toContain('Friday, Dec 4');
        expect(within(region).getByRole('listitem').textContent).toBe('An article');
    });

    test('the heading shows the count label', () => {
        renderFolder();

        expect(screen.getByRole('heading', { level: 2 }).textContent).toContain('4 shown');
    });

    test('a screen reader hears the count as words, while the badge shows the number', () => {
        renderFolder('6', '6 articles');

        expect(screen.getByRole('heading', { level: 2, name: 'Today Friday, Dec 4 6 articles' })).toBeTruthy();
        expect(screen.getByText('6').getAttribute('aria-hidden')).toBe('true');
    });

    test('a folder with no range shows no range', () => {
        const november: DayGroup = { key: '2026-11', kind: 'month', label: 'November', range: '', items: [] };
        const { container } = render(
            <DayFolder group={november} color={LEMON} isToday={false} countLabel="3" spokenCount="3 articles">
                <li>An article</li>
            </DayFolder>,
        );

        expect(screen.getByRole('heading', { level: 2, name: 'November 3 articles' })).toBeTruthy();
        expect(container.querySelectorAll('h2 > span[class="text-meta"]').length).toBe(0);
    });

    test('the spine has the page colour', () => {
        renderFolder();

        expect(screen.getByRole('list').style.borderLeftColor).toBe(LEMON);
    });
    // The reader's margin window sits beside the text the whole time: the quiet form drops what shouts.
    test('the quiet form has no tab fill, a plain count and a thin spine', () => {
        render(
            <DayFolder group={{ label: 'In Design', range: '' }} color={LEMON} isToday={false} countLabel="78" spokenCount="78 articles" quiet>
                <li>An article</li>
            </DayFolder>,
        );

        const tab = screen.getByRole('heading', { level: 2 });
        const count = within(tab).getByText('78');
        const panel = screen.getByRole('list');

        expect(tab.style.background).toBe('');
        expect(tab.className).toContain('border-l-2');
        expect(tab.style.borderLeftColor).toBe(LEMON);
        expect(count.className).not.toContain('bg-on-field');
        expect(count.className).toContain('text-muted');
        expect(panel.className).toContain('border-l-2');
        expect(panel.className).not.toContain('bg-ground');
    });

    test('the default form keeps its tinted tab, count pill and 4px spine', () => {
        renderFolder('6', '6 articles');

        const tab = screen.getByRole('heading', { level: 2 });

        expect(tab.style.background).not.toBe('');
        expect(within(tab).getByText('6').className).toContain('bg-on-field');
        expect(screen.getByRole('list').className).toContain('border-l-4');
    });
});
