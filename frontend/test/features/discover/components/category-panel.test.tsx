// A category unfolds in place: only it, with the focus kept on its button.

import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { CategoryPanel } from '../../../../src/features/discover/components/category-panel';
import { DiscoverStoreProvider } from '../../../../src/features/discover/discover-store';
import { withDom } from '../../../helpers/dom';

withDom();

function panel(id: string, name: string, feedCount: number) {
    return (
        <CategoryPanel key={id} id={id} name={name} color="red" feedCount={feedCount} shape="cover" sticker={null} more={feedCount > 3 && <li>The rest of {name}</li>}>
            <li>First of {name}</li>
        </CategoryPanel>
    );
}

describe('CategoryPanel', () => {
    test('is a region named after its category, which an address can point at', () => {
        render(<DiscoverStoreProvider>{panel('science', 'Science', 6)}</DiscoverStoreProvider>);

        const region = screen.getByRole('region', { name: 'Science' });

        expect(region.id).toBe('science');
        expect(screen.getByRole('heading', { level: 3 }).textContent).toBe('Science');
    });

    test('"All 6 Feeds" opens only its own category, turns to "Show Fewer" and keeps the focus', () => {
        render(<DiscoverStoreProvider>{panel('science', 'Science', 6)}{panel('culture', 'Culture', 5)}</DiscoverStoreProvider>);

        const button = screen.getByRole('button', { name: 'All 6 Feeds in Science' });
        const rest = document.getElementById(button.getAttribute('aria-controls')!)!;

        expect(rest.textContent).toBe('The rest of Science');
        expect(button.getAttribute('aria-expanded')).toBe('false');
        button.focus();
        act(() => fireEvent.click(button));

        expect(button.getAttribute('aria-expanded')).toBe('true');
        expect(button.textContent).toBe('Show Fewer in Science');
        expect(document.activeElement).toBe(button);
        expect(screen.getByRole('region', { name: 'Science' }).hasAttribute('data-open')).toBe(true);
        expect(screen.getByRole('region', { name: 'Culture' }).hasAttribute('data-open')).toBe(false);

        act(() => fireEvent.click(button));

        expect(button.textContent).toBe('All 6 Feeds in Science');
        expect(screen.getByRole('region', { name: 'Science' }).hasAttribute('data-open')).toBe(false);
    });

    test('has no button when the first cards are all there is, only their number', () => {
        render(<DiscoverStoreProvider>{panel('travel', 'Travel', 3)}</DiscoverStoreProvider>);

        expect(screen.queryByRole('button')).toBeNull();
        expect(screen.getByText('3 Feeds')).toBeTruthy();
    });
});
