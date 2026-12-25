// FeedProblemBox: the problem a broken feed has, what to do about it and when it last worked, its ways out (Retry,
// Settings, a new address or the site, Unsubscribe…) and the Retry line, then "Back working".

import { withDom } from '../../../helpers/dom';
import type { Subscription } from '@frontpage/shared';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, mock, test } from 'bun:test';
import { createRef } from 'react';
import { renderToString } from 'react-dom/server';
import { FeedProblemBox } from '../../../../src/app/(app)/_components/feed-problem-box';
import type { RetryControl, RetryState } from '../../../../src/app/(app)/_hooks/use-retry-feed';
import { feedStatus, retryWaitMessage } from '../../../../src/app/(app)/_lib/feed-status';
import { readerDayOptions } from '../../../../src/features/items/day-groups';
import { subscriptionFeedHref } from '../../../../src/lib/routes';
import { found, subscription } from '../../../helpers/reader';

withDom();

const FAILING: Subscription = {
    ...subscription('s1', 'f1', 'The Verge', null),
    health: 'error',
    lastSuccessAt: '2026-12-04T07:40:00.000Z',
    lastFetchedAt: '2026-12-04T09:40:00.000Z',
    lastError: { code: 'http_5xx', message: 'Service Unavailable', upstreamStatus: 503, retryable: true },
};
const DEAD: Subscription = { ...FAILING, health: 'dead', siteUrl: 'https://www.theverge.com' };
const ADDRESS: Subscription = { ...FAILING, lastError: { code: 'not_a_feed', message: 'Not a feed', upstreamStatus: null, retryable: false } };
const SITE = 'https://www.theverge.com';

function control(state: RetryState = { kind: 'idle' }, retry = async () => {}): RetryControl {
    return { state, retry };
}

function box(sub: Subscription, retry: RetryControl = control(), onUnsubscribe?: () => void, onAddNewAddress?: () => void) {
    return <FeedProblemBox subscription={sub} status={feedStatus(sub)} retry={retry} onUnsubscribe={onUnsubscribe} onAddNewAddress={onAddNewAddress} />;
}

// FAILING after a retry worked, with the box the reader saw before it.
function back() {
    return <FeedProblemBox subscription={{ ...FAILING, health: 'active', lastError: null }} status={null} lastBroken={feedStatus(FAILING) ?? undefined} retry={control({ kind: 'recovered' })} />;
}

// The action bar's links and buttons, in DOM order.
function actionNames() {
    return screen.getAllByRole('link').concat(screen.getAllByRole('button', { name: (name) => name !== 'Why, and What to Do' }))
        .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
        .map((element) => element.textContent);
}

function retryLine() {
    return found(screen.getByRole('region').querySelector<HTMLElement>('[aria-live="polite"]') ?? undefined);
}

describe('FeedProblemBox', () => {
    test('a feed that may come back offers Retry and a quiet Manage in Settings link to its own row in Settings', () => {
        render(box(FAILING));

        expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy();
        expect(screen.getByRole('link', { name: 'Manage in Settings' }).getAttribute('href')).toBe(subscriptionFeedHref('s1'));
    });

    // Every site address is a web one, so "Open website" would show wherever it may. The primary comes first in the DOM
    // (on top on phones; on the right when wide, the links reversed onto its left), then the links in order.
    test.each<[string, Subscription, string[]]>([
        ['Retry, for a feed that may come back', { ...FAILING, siteUrl: SITE }, ['Retry', 'Manage in Settings', 'Open Website (opens in new tab)']],
        [
            'Retry, for a failing feed a new address may fix',
            { ...FAILING, siteUrl: SITE, lastError: { code: 'http_4xx', message: 'Forbidden', upstreamStatus: 403, retryable: true } },
            ['Retry', 'Manage in Settings', 'Add New Address…'],
        ],
        ['Retry, for a dead feed', DEAD, ['Retry', 'Manage in Settings', 'Add New Address…', 'Unsubscribe…']],
        [
            'Manage in Settings, for a passing problem the server stopped retrying',
            { ...FAILING, siteUrl: SITE, lastError: { code: 'http_5xx', message: 'Service Unavailable', upstreamStatus: 503, retryable: false } },
            ['Manage in Settings', 'Add New Address…'],
        ],
        ['Add New Address…, for a broken address', { ...ADDRESS, siteUrl: SITE }, ['Add New Address…', 'Manage in Settings', 'Unsubscribe…']],
        [
            'Add New Address…, for a dead feed Retry can’t help',
            { ...DEAD, lastError: { code: 'timeout', message: 'Timed out', upstreamStatus: null, retryable: false } },
            ['Add New Address…', 'Manage in Settings', 'Unsubscribe…'],
        ],
    ])('leads with %s, then its links', (_, sub, names) => {
        render(box(sub, control(), mock(() => {}), mock(() => {})));

        expect(actionNames()).toEqual(names);
        expect(screen.getByRole('link', { name: 'Manage in Settings' }).getAttribute('href')).toBe(subscriptionFeedHref('s1'));
    });

    test('Add new address… calls onAddNewAddress, as the primary and as a link', () => {
        const onAddNewAddress = mock(() => {});
        const { unmount } = render(box(ADDRESS, control(), undefined, onAddNewAddress));

        fireEvent.click(screen.getByRole('button', { name: 'Add New Address…' }));
        unmount();
        render(box(DEAD, control(), undefined, onAddNewAddress));
        fireEvent.click(screen.getByRole('button', { name: 'Add New Address…' }));

        expect(onAddNewAddress).toHaveBeenCalledTimes(2);
    });

    test('Open website opens the site in a new tab, with the open-original icon', () => {
        render(box({ ...FAILING, siteUrl: SITE }));

        const site = screen.getByRole('link', { name: 'Open Website (opens in new tab)' });

        expect(site.getAttribute('href')).toBe('https://www.theverge.com');
        expect(site.getAttribute('target')).toBe('_blank');
        expect(site.getAttribute('rel')).toBe('noopener noreferrer');
        expect(site.querySelector('svg.lucide-external-link')?.getAttribute('aria-hidden')).toBe('true');
        expect(site.textContent).not.toContain('↗');
    });

    // The address comes from the feed, so only a web address becomes a link.
    test.each([null, '', 'javascript:alert(1)', 'data:text/html,x', '//evil.example'])('a site address of %p gives no Open website', (siteUrl) => {
        render(box({ ...FAILING, siteUrl }));

        expect(screen.queryByRole('link', { name: /Open Website/ })).toBeNull();
    });

    test.each([
        ['a dead feed', () => DEAD],
        ['a broken address', () => ADDRESS],
    ])('%s offers Unsubscribe…, a quiet button that calls onUnsubscribe', (_, sub) => {
        const onUnsubscribe = mock(() => {});

        render(box(sub(), control(), onUnsubscribe));
        fireEvent.click(screen.getByRole('button', { name: 'Unsubscribe…' }));

        expect(onUnsubscribe).toHaveBeenCalledTimes(1);
    });

    test('a feed that is only unreachable has no Unsubscribe…', () => {
        render(box(FAILING, control(), mock(() => {})));

        expect(screen.queryByRole('button', { name: 'Unsubscribe…' })).toBeNull();
    });

    test('is a region named by its headline, and can take focus', () => {
        const boxRef = createRef<HTMLElement>();

        render(<FeedProblemBox subscription={FAILING} status={feedStatus(FAILING)} retry={control()} boxRef={boxRef} />);

        const region = screen.getByRole('region', { name: "Couldn't reach this feed." });

        expect(boxRef.current).toBe(region);

        region.focus();

        expect(document.activeElement).toBe(region);
    });

    // The answer takes the dates' line: one cell stacks the dates, a hidden copy of the longest answer that keeps the
    // cell's height, and the live line, so the box never grows when a retry answers and each answer is read once.
    test('the Retry line shares one cell with the dates and the longest answer, and is the bar\'s only live region', () => {
        render(box(DEAD, control(), mock(() => {})));

        const line = retryLine();
        const cell = found(line.parentElement ?? undefined);
        const layers = [...cell.children];
        const [dates, ghost] = layers;

        expect(cell.classList.contains('grid')).toBe(true);
        expect(layers).toHaveLength(3);
        expect(layers.every((layer) => layer.classList.contains('col-start-1') && layer.classList.contains('row-start-1'))).toBe(true);
        expect(dates?.textContent).toMatch(/^Last worked /);
        expect(ghost?.getAttribute('aria-hidden')).toBe('true');
        expect(ghost?.classList.contains('invisible')).toBe(true);
        expect(ghost?.textContent).toBe(retryWaitMessage('limit'));
        expect(layers.at(-1)).toBe(line);
        expect(line.textContent).toBe('');
        expect(line.classList.contains('invisible')).toBe(false);
        expect(screen.getByRole('region').querySelectorAll('[aria-live]')).toHaveLength(1);
        expect(screen.getByRole('region').querySelector('[class*="min-h-["]')).toBeNull();
    });

    test('an answer hides the dates and shows in their place, still visible to be read', () => {
        render(box(FAILING, control({ kind: 'still-failing', triedAt: '2026-12-04T13:13:00.000Z' })));

        const line = retryLine();
        const dates = found(line.parentElement?.firstElementChild ?? undefined);

        expect(dates.classList.contains('invisible')).toBe(true);
        expect(line.classList.contains('invisible')).toBe(false);
        expect(line.textContent).toMatch(/^Still can't reach it\. Tried /);
    });

    test('the Retry line says a retry still failed, or how long to wait', () => {
        const { rerender } = render(box(FAILING, control({ kind: 'still-failing', triedAt: '2026-12-04T13:13:00.000Z' })));

        expect(retryLine().textContent).toMatch(/^Still can't reach it\. Tried /);

        rerender(box(FAILING, control({ kind: 'waiting', until: Date.now() + 60_000, reason: 'limit' })));

        expect(retryLine().textContent).toBe('Too many retries at once. Try again in a little while.');
    });

    // Below 34em the details fold behind a button; from 34em up they always show and the button is gone.
    test('on phones the details sit behind "Why, and what to do", which opens them', () => {
        render(box(FAILING));

        const toggle = screen.getByRole('button', { name: 'Why, and What to Do' });
        const details = found(screen.getByRole('region').querySelector('dl') ?? undefined);

        expect(toggle.className).toContain('@min-[34em]:hidden');
        expect(toggle.className).toContain('h-auto');
        expect(toggle.className).toContain('min-h-11');
        expect(toggle.getAttribute('aria-expanded')).toBe('false');
        expect(toggle.getAttribute('aria-controls')).toBe(details.id);
        expect(details.className).toContain('@max-[34em]:hidden');
        fireEvent.click(toggle);
        expect(toggle.getAttribute('aria-expanded')).toBe('true');
        expect(details.className).not.toContain('@max-[34em]:hidden');
    });

    test('the DOM order is the headline, the button, the details, the dates and answer, then the actions', () => {
        render(box(FAILING));

        const region = screen.getByRole('region');
        const dl = found(region.querySelector('dl') ?? undefined);
        const cell = found(region.querySelector('[aria-live="polite"]') ?? undefined);
        const order = [screen.getByRole('heading'), screen.getByRole('button', { name: 'Why, and What to Do' }), dl, cell, screen.getByRole('button', { name: 'Retry' })];

        order.slice(1).forEach((node, i) => expect(order[i]!.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy());
        expect(dl.contains(cell)).toBe(false);
    });

    test('a feed that is back has no details to fold, so no button', () => {
        render(<FeedProblemBox subscription={FAILING} status={null} retry={control({ kind: 'recovered' })} />);

        expect(screen.queryByRole('button', { name: 'Why, and What to Do' })).toBeNull();
    });

    test('shows the tab, what happened and what the reader can do', () => {
        render(box(FAILING));

        expect(screen.getByText("Can't reach")).toBeTruthy();
        expect(screen.getByText('What happened').nextElementSibling?.textContent).toBe(feedStatus(FAILING)?.what);
        expect(screen.getByText('What you can do').nextElementSibling?.textContent).toBe(feedStatus(FAILING)?.can);
    });

    test('Retry calls the control, and while it runs reads "Retrying…" and is busy', () => {
        const retry = mock(async () => {});
        const { rerender } = render(box(FAILING, control({ kind: 'idle' }, retry)));

        fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

        expect(retry).toHaveBeenCalledTimes(1);

        rerender(box(FAILING, control({ kind: 'retrying' }, retry)));

        const busy = screen.getByRole('button', { name: 'Retrying…' });

        expect(busy.getAttribute('aria-busy')).toBe('true');

        fireEvent.click(busy);

        expect(retry).toHaveBeenCalledTimes(1);
    });

    test('"Last tried" shows the clock today and the day with it on any other day', () => {
        const { unmount } = render(box({ ...FAILING, lastFetchedAt: new Date().toISOString() }));

        expect(screen.getByText(/Last tried/).textContent).not.toMatch(/[A-Z][a-z]{2} \d/);
        unmount();
        render(box({ ...FAILING, lastFetchedAt: '2020-01-05T09:40:00.000Z' }));
        expect(screen.getByText(/Last tried/).textContent).toMatch(/Last tried \w{3} 5, 2020, /);
    });

    test('a feed that never worked says "never"', () => {
        render(box({ ...FAILING, lastSuccessAt: null }));

        expect(screen.getByText(/Last worked/).textContent).toBe('Last worked never');
    });

    test('a recovered feed with no problem left says it is back, with no actions', () => {
        render(<FeedProblemBox subscription={{ ...FAILING, health: 'active', lastError: null }} status={null} retry={control({ kind: 'recovered' })} />);

        expect(screen.getByRole('region', { name: 'This feed is back.' })).toBeTruthy();
        expect(screen.getByText('Back working')).toBeTruthy();
        expect(screen.getByText('Its newest articles are in the list below.')).toBeTruthy();
        expect(screen.queryByRole('button')).toBeNull();
    });

    // The box the reader saw stays as an unseen ghost behind "This feed is back.", so the list below never moves up.
    test('a recovered feed keeps the broken box as an inert, invisible ghost in the same cell, with no ids or live region', () => {
        const { container } = render(back());
        const ghost = found(container.querySelector<HTMLElement>('[inert]') ?? undefined);
        const cell = found(ghost.parentElement ?? undefined);
        const region = screen.getByRole('region');
        const label = found(document.getElementById(region.getAttribute('aria-labelledby') ?? '') ?? undefined);

        expect(ghost.classList.contains('invisible')).toBe(true);
        expect(ghost.textContent).toContain("Couldn't reach this feed.");
        expect(ghost.querySelectorAll('[id], [aria-live]')).toHaveLength(0);
        expect(cell.classList.contains('grid')).toBe(true);
        expect([...cell.children].every((layer) => layer.classList.contains('col-start-1') && layer.classList.contains('row-start-1'))).toBe(true);
        expect(label.textContent).toBe('This feed is back.');
        expect(label.closest('[inert]')).toBeNull();
        expect(region.querySelectorAll('[aria-live]')).toHaveLength(0);
    });

    // On phones the ghost is only as tall as the box was: folded, or opened by the reader.
    test.each([
        ['folded', false],
        ['open', true],
    ])("the ghost's details are %s, as the box's were", (_, opened) => {
        const { rerender, container } = render(box(FAILING, control({ kind: 'retrying' })));

        if (opened)
            fireEvent.click(screen.getByRole('button', { name: 'Why, and What to Do' }));

        rerender(back());

        expect(found(container.querySelector('[inert] dl') ?? undefined).className.includes('@max-[34em]:hidden')).toBe(!opened);
    });

    test('a feed broken again after a retry worked shows its problem again', () => {
        render(box(FAILING, control({ kind: 'recovered' })));

        expect(screen.getByRole('region', { name: "Couldn't reach this feed." })).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy();
    });

    // en-CA writes "1:13 p.m.", which already ends the sentence.
    test.each([
        ['en-CA', "Still can't reach it. Tried 1:13 p.m."],
        ['en-GB', "Still can't reach it. Tried 13:13."],
    ])('"Tried" in %s ends with one full stop', (locale, text) => {
        // The reader's options are read once per page load; this test swaps them for its own and puts them back.
        const options = readerDayOptions();
        const saved = { ...options };

        Object.assign(options, { locale, timeZone: 'UTC' });

        try {
            render(box(FAILING, control({ kind: 'still-failing', triedAt: '2026-12-04T13:13:00.000Z' })));

            expect(screen.getByText(/^Still can't reach it/).textContent).toBe(text);
        } finally {
            Object.assign(options, saved);
        }
    });

    test('the server HTML has no dates, so it never disagrees with the browser', () => {
        const html = renderToString(box(FAILING));

        expect(html).toContain('Last worked');
        expect(html).not.toContain('<time');
    });
});
