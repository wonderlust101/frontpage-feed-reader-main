// The signed-in shell around Discover: two tabs, no sidebar there, and Settings' way back to it.

import { path } from '../../../helpers/navigation';
import '../../../helpers/popover';
import { withDom } from '../../../helpers/dom';
import { act, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { ReaderShell } from '../../../../src/app/(app)/_components/reader-shell';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { CATEGORY_LIST, PREFERENCES, SUBSCRIPTION_LIST } from '../../../helpers/reader';

withDom();

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
    api.answer('GET', /^\/api\//, ...Array.from({ length: 5 }, () => ({ held: true })));
});

afterEach(() => {
    path.name = '/all';
    api.restore();
});

const LISTS = Promise.resolve({ categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES, sidebarSort: 'yours' as const, readerKey: 'r1' });

// Answers a way to open another page in the same shell.
async function openShell(pathname: string) {
    const shell = () => (
        <ReaderShell lists={LISTS} account={null}>
            <h1>Page</h1>
        </ReaderShell>
    );

    path.name = pathname;

    const { rerender } = await act(async () => render(shell()));

    return (next: string) => {
        path.name = next;
        act(() => rerender(shell()));
    };
}

function sidebar() {
    return screen.queryByRole('complementary', { name: 'Sidebar' });
}

describe('ReaderShell on Discover', () => {
    test('has both tabs, and no sidebar until the front page is open', async () => {
        const open = await openShell('/discover');
        const tabs = within(screen.getByRole('navigation', { name: 'Sections' }));

        expect(tabs.getAllByRole('link').map((tab) => tab.textContent)).toEqual(['Front Page', 'Discover']);
        expect(tabs.getByRole('link', { name: 'Discover' }).getAttribute('aria-current')).toBe('true');
        expect(sidebar()).toBeNull();

        open('/all');

        expect(tabs.getByRole('link', { name: 'Front Page' }).getAttribute('aria-current')).toBe('true');
        expect(sidebar()).not.toBeNull();
    });

    test('Settings opened from it leads back to it', async () => {
        const open = await openShell('/discover');

        open('/settings');

        expect(within(sidebar()!).getAllByRole('link', { name: 'Back to Discover' })[0]?.getAttribute('href')).toBe('/discover');
    });
});
