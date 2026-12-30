// The App Shell demo: its Sign Out signs nobody out, and its numbers are those of the feeds it shows.

import '../../../../helpers/navigation';
import { withDom } from '../../../../helpers/dom';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { expect, test } from 'bun:test';
import { AppShellDemo } from '../../../../../src/app/design-system/_components/demos/app-shell-demo';
import { getCategory, SAMPLE_ITEMS } from '../../../../../src/app/design-system/_data/sample-data';

withDom();

test('Sign Out does nothing: a reader trying the page stays signed in', async () => {
    render(<AppShellDemo />);
    await act(async () => void fireEvent.click(screen.getAllByRole('button', { name: 'Sign Out', hidden: true })[0]!));

    expect(screen.queryByText('Signing Out…')).toBeNull();
});

test('the open category’s line counts the articles and feeds under it', () => {
    render(<AppShellDemo />);

    const { name, sources } = getCategory('programming');
    const articles = SAMPLE_ITEMS.filter((item) => item.category === 'programming').length;

    expect(screen.getByText(`${articles} unread · ${sources.length} feeds`).parentElement?.textContent).toContain(name);
});

test('shows the shell as a guest has it, and back', () => {
    render(<AppShellDemo />);

    const guest = screen.getByRole('button', { name: 'Guest' });
    const reader = screen.getByRole('button', { name: 'Signed in' });

    fireEvent.click(guest);
    expect([reader, guest].map((button) => button.getAttribute('aria-pressed'))).toEqual(['false', 'true']);
    expect(screen.queryByRole('button', { name: 'Sign Out', hidden: true })).toBeNull();

    fireEvent.click(reader);
    expect(screen.getAllByRole('button', { name: 'Sign Out', hidden: true }).length).toBeGreaterThan(0);
});
