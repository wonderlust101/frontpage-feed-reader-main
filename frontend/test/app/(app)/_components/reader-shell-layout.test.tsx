// The signed-in shell hands its pages the layout a new reader starts with: the server's HTML has it, skeleton included,
// and the browser's first render agrees. Around the welcome it draws nothing.

import { path } from '../../../helpers/navigation';
import '../../../helpers/popover';
import { withDom } from '../../../helpers/dom';
import type { PageLayout, Preferences } from '@frontpage/shared';
import { act } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, spyOn, test, type Mock } from 'bun:test';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { ReaderListPage } from '../../../../src/app/(app)/_components/reader-list-page';
import { ReaderShell } from '../../../../src/app/(app)/_components/reader-shell';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { CATEGORY_LIST, SUBSCRIPTION_LIST } from '../../../helpers/reader';

withDom();

let api: ApiStub;
let errors: Mock<typeof console.error>;

beforeEach(() => {
    // Silent, as React also reports the dialogs' autofocus here, which happy-dom reads otherwise.
    errors = spyOn(console, 'error').mockImplementation(() => {});
    api = stubApi();
    api.answer('GET', /^\/api\//, ...Array.from({ length: 5 }, () => ({ held: true })));
});

afterEach(() => {
    path.name = '/all';
    errors.mockRestore();
    api.restore();
    document.body.replaceChildren();
});

const NOTHING_PICKED: Preferences = { layout: 'list', uncategorizedLayout: null, isLayoutPicked: false, seen: [] };

// Settled, as React marks a promise it has read, so it is taken at once. Without a first page the browser asks for the
// articles, and the skeleton shows meanwhile.
function settled<T>(value: T): Promise<T> {
    return Object.assign(Promise.resolve(value), { status: 'fulfilled', value });
}

const FRONT_PAGE = <ReaderListPage scope={{ kind: 'all' }} title="Front Page" color="red" firstPage={settled(null)} unreadOnly={false} />;

function shell(startLayout: PageLayout, preferences: Preferences, page = FRONT_PAGE) {
    const lists = { categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST, preferences: { preferences }, sidebarSort: 'yours' as const, readerKey: 'r1', startLayout };

    return (
        <ReaderShell lists={settled(lists)} account={null}>
            {page}
        </ReaderShell>
    );
}

function skeletonLayout(host: HTMLElement) {
    return host.querySelector<HTMLElement>('[role="status"][data-layout]')?.dataset.layout;
}

function switcherLayout(host: HTMLElement) {
    return host.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]')?.dataset.layout;
}

describe('ReaderShell on the welcome', () => {
    test('draws no header, sidebar, search or <main> of its own around it', () => {
        path.name = '/welcome';

        const host = document.createElement('div');

        host.innerHTML = renderToString(shell('list', NOTHING_PICKED, <main>The welcome</main>));

        expect(host.innerHTML).toBe('<main>The welcome</main>');
    });
});

describe('ReaderShell', () => {
    test.each<[string, PageLayout, Preferences, PageLayout]>([
        ['nothing picked, on a phone', 'media', NOTHING_PICKED, 'media'],
        ['nothing picked, on a computer', 'list', NOTHING_PICKED, 'list'],
        ['List picked, on a phone', 'media', { ...NOTHING_PICKED, isLayoutPicked: true }, 'list'],
    ])('%s: the server and the browser draw the same layout first', async (_case, startLayout, preferences, layout) => {
        const host = document.createElement('div');
        const mismatches: unknown[] = [];

        document.body.append(host);
        host.innerHTML = renderToString(shell(startLayout, preferences));

        expect(skeletonLayout(host)).toBe(layout);
        expect(switcherLayout(host)).toBe(layout);

        const root = await act(async () => hydrateRoot(host, shell(startLayout, preferences), { onRecoverableError: (error) => mismatches.push(error) }));

        expect(skeletonLayout(host)).toBe(layout);
        expect(switcherLayout(host)).toBe(layout);
        expect(mismatches).toEqual([]);
        expect(errors.mock.calls.join(' ')).not.toMatch(/data-layout|aria-checked/);

        await act(async () => root.unmount());
    });
});
