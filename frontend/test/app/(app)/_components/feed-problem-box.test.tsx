// FeedProblemBox: what happened to a broken feed, when it last worked, its one main action and quieter ways out, the live
// answer to a check, then "Back Working".

import { withDom } from '../../../helpers/dom';
import type { Subscription } from '@frontpage/shared';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, jest, mock, test } from 'bun:test';
import { createRef } from 'react';
import { renderToString } from 'react-dom/server';
import { BACK_WORKING_MS, FeedProblemBox } from '../../../../src/app/(app)/_components/feed-problem-box';
import type { RetryControl, RetryState } from '../../../../src/app/(app)/_hooks/use-retry-feed';
import { feedStatus } from '../../../../src/app/(app)/_lib/feed-status';
import { readerDayOptions } from '../../../../src/features/items/day-groups';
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
    return { state, retry, dismiss: () => {} };
}

function box(sub: Subscription, retry: RetryControl = control(), onUnsubscribe?: () => void, onAddNewAddress?: () => void) {
    return <FeedProblemBox subscription={sub} status={feedStatus(sub)} retry={retry} onUnsubscribe={onUnsubscribe} onAddNewAddress={onAddNewAddress} />;
}

// FAILING after a retry worked, with the box the reader saw before it.
function back() {
    return <FeedProblemBox subscription={{ ...FAILING, health: 'active', lastError: null }} status={null} lastBroken={feedStatus(FAILING) ?? undefined} retry={control({ kind: 'recovered' })} />;
}

// The card's links and buttons, in DOM order.
function actionNames() {
    return screen.queryAllByRole('link').concat(screen.getAllByRole('button'))
        .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
        .map((element) => element.textContent?.replace('Checking…', '') || element.textContent);
}

function retryLine() {
    return found(screen.getByRole('region').querySelector<HTMLElement>('[aria-live="polite"]') ?? undefined);
}

describe('FeedProblemBox', () => {
    // The main one comes first in the DOM: on top on phones, on the left when wide.
    test.each<[string, Subscription, string[]]>([
        ['Check Again, for a feed that may come back', { ...FAILING, siteUrl: SITE }, ['Check Again', 'Open Website (opens in new tab)']],
        [
            'Check Again, for a site that can’t be found',
            { ...FAILING, siteUrl: SITE, lastError: { code: 'network', message: 'No host', upstreamStatus: null, retryable: false } },
            ['Check Again', 'Find New Address'],
        ],
        ['Find New Address, for a broken address', { ...ADDRESS, siteUrl: SITE }, ['Find New Address', 'Unsubscribe']],
        ['Find New Address, for a dead feed', DEAD, ['Find New Address', 'Check Again', 'Unsubscribe']],
        [
            'Find New Address, for a dead feed a check can’t help',
            { ...DEAD, lastError: { code: 'too_large', message: 'Too large', upstreamStatus: null, retryable: false } },
            ['Find New Address', 'Unsubscribe'],
        ],
    ])('leads with %s, then its links', (_, sub, names) => {
        render(box(sub, control(), mock(() => {}), mock(() => {})));

        expect(actionNames()).toEqual(names);
    });

    test('Find New Address calls onAddNewAddress', () => {
        const onAddNewAddress = mock(() => {});

        render(box(ADDRESS, control(), undefined, onAddNewAddress));
        fireEvent.click(screen.getByRole('button', { name: 'Find New Address' }));

        expect(onAddNewAddress).toHaveBeenCalledTimes(1);
    });

    test('Open Website opens the site in a new tab', () => {
        render(box({ ...FAILING, siteUrl: SITE }));

        const site = screen.getByRole('link', { name: 'Open Website (opens in new tab)' });

        expect(site.getAttribute('href')).toBe('https://www.theverge.com');
        expect(site.getAttribute('target')).toBe('_blank');
        expect(site.getAttribute('rel')).toBe('noopener noreferrer');
    });

    // The address comes from the feed, so only a web address becomes a link.
    test.each([null, '', 'javascript:alert(1)', 'data:text/html,x', '//evil.example'])('a site address of %p gives no Open website', (siteUrl) => {
        render(box({ ...FAILING, siteUrl }));

        expect(screen.queryByRole('link', { name: /Open Website/ })).toBeNull();
    });

    test.each([
        ['a dead feed', () => DEAD],
        ['a broken address', () => ADDRESS],
    ])('%s offers Unsubscribe, a quiet button that calls onUnsubscribe', (_, sub) => {
        const onUnsubscribe = mock(() => {});

        render(box(sub(), control(), onUnsubscribe));
        fireEvent.click(screen.getByRole('button', { name: 'Unsubscribe' }));

        expect(onUnsubscribe).toHaveBeenCalledTimes(1);
    });

    test('a feed that is only unreachable has no Unsubscribe', () => {
        render(box(FAILING, control(), mock(() => {})));

        expect(screen.queryByRole('button', { name: 'Unsubscribe' })).toBeNull();
    });

    test('is a region named by its headline, and can take focus', () => {
        const boxRef = createRef<HTMLElement>();

        render(<FeedProblemBox subscription={FAILING} status={feedStatus(FAILING)} retry={control()} boxRef={boxRef} />);

        const region = screen.getByRole('region', { name: 'This Site Is Having Problems' });

        expect(boxRef.current).toBe(region);

        region.focus();

        expect(document.activeElement).toBe(region);
    });

    // The answer takes the dates' line: one cell stacks the dates, a hidden copy of the longest answer that keeps the
    // cell's height, and the live line, so the box never grows when a retry answers and each answer is read once.
    test('the answer shares one cell with the dates and the longest answer, and is the card\'s only live region', () => {
        render(box(DEAD, control(), mock(() => {})));

        const line = retryLine();
        const cell = found(line.parentElement ?? undefined);
        const layers = [...cell.children];
        const [dates, ghost] = layers;

        expect(cell.classList.contains('grid')).toBe(true);
        expect(layers).toHaveLength(3);
        expect(layers.every((layer) => layer.classList.contains('col-start-1') && layer.classList.contains('row-start-1'))).toBe(true);
        expect(dates?.textContent).toMatch(/^Worked until /);
        expect(ghost?.getAttribute('aria-hidden')).toBe('true');
        expect(ghost?.classList.contains('invisible')).toBe(true);
        expect(ghost?.textContent).toBe('Still a no-show. We’ve tried again 22 times, last at 12:00 a.m. Give it a few minutes.');
        expect(layers.at(-1)).toBe(line);
        expect(line.textContent).toBe('');
        expect(line.classList.contains('invisible')).toBe(false);
        expect(screen.getByRole('region').querySelectorAll('[aria-live]')).toHaveLength(1);
        expect(screen.getByRole('region').querySelector('[class*="min-h-["]')).toBeNull();
    });

    test('an answer hides the dates and shows in their place, still visible to be read', () => {
        render(box(FAILING, control({ kind: 'still-failing', triedAt: '2026-12-04T13:13:00.000Z', tries: 1 })));

        const line = retryLine();
        const dates = found(line.parentElement?.firstElementChild ?? undefined);

        expect(dates.classList.contains('invisible')).toBe(true);
        expect(line.classList.contains('invisible')).toBe(false);
        expect(line.textContent).toMatch(/^Still a no-show\. We tried again at /);
    });

    test('the answer says a check still failed, or how long to wait', () => {
        const { rerender } = render(box(FAILING, control({ kind: 'still-failing', triedAt: '2026-12-04T13:13:00.000Z', tries: 1 })));

        expect(retryLine().textContent).toMatch(/^Still a no-show\. We tried again at /);

        rerender(box(FAILING, control({ kind: 'still-failing', triedAt: '2026-12-04T13:13:00.000Z', tries: 2 })));

        expect(retryLine().textContent).toMatch(/^Still a no-show\. We’ve tried again twice, last at .+ Give it a few minutes\.$/);

        rerender(box(FAILING, control({ kind: 'waiting', until: Date.now() + 60_000, reason: 'limit' })));

        expect(retryLine().textContent).toBe('Too many retries at once. Try again in a little while.');
    });

    // The hook's own timer can be asleep with a hidden page.
    test('a wait that is over by the clock lets the reader check again', () => {
        const retry = mock(async () => {});

        render(box(FAILING, control({ kind: 'waiting', until: Date.now() - 1, reason: 'limit' }, retry)));

        const button = screen.getByRole('button', { name: 'Check Again' });

        expect(button.getAttribute('aria-disabled')).toBeNull();
        fireEvent.click(button);
        expect(retry).toHaveBeenCalledTimes(1);
        expect(retryLine().textContent).toBe('');
    });

    test('the last answer stays while the next check runs: the dates never flash back', () => {
        const { rerender } = render(box(FAILING, control({ kind: 'still-failing', triedAt: '2026-12-04T13:13:00.000Z', tries: 1 })));
        const said = retryLine().textContent;

        rerender(box(FAILING, control({ kind: 'retrying' })));

        expect(retryLine().textContent).toBe(said);
        expect(found(retryLine().parentElement?.firstElementChild ?? undefined).classList.contains('invisible')).toBe(true);
    });

    test('says what happened under its label, which is red only when the reader has to act, as is its Tried badge', () => {
        const { rerender } = render(box(FAILING));

        expect(screen.getByText('Trying Again Soon').className).toContain('bg-workspace text-warning');
        expect(screen.getByText(/tripped over its own feed/)).toBeTruthy();

        rerender(box({ ...FAILING, lastError: { code: 'timeout', message: 'Timed out', upstreamStatus: null, retryable: true } }));
        expect(screen.getByText('Can’t Reach').className).toContain('bg-workspace text-warning');
        expect(screen.getByText(/^Tried/).className).toContain('text-warning');

        rerender(box(ADDRESS));
        expect(screen.getByText('Address Broken').className).toContain('bg-destructive');
        expect(screen.getByText(/^Tried/).className).toContain('text-error');
    });

    test('Check Again calls the control, and while it runs reads "Checking…" and is busy', () => {
        const retry = mock(async () => {});
        const { rerender } = render(box(FAILING, control({ kind: 'idle' }, retry)));

        fireEvent.click(screen.getByRole('button', { name: 'Check Again' }));

        expect(retry).toHaveBeenCalledTimes(1);

        rerender(box(FAILING, control({ kind: 'retrying' }, retry)));

        const busy = screen.getByRole('button', { name: 'Checking…' });

        expect(busy.getAttribute('aria-busy')).toBe('true');

        fireEvent.click(busy);

        expect(retry).toHaveBeenCalledTimes(1);
    });

    test('"Worked until" gives the clock today and the day before that', () => {
        const { unmount } = render(box({ ...FAILING, lastSuccessAt: new Date().toISOString() }));

        expect(screen.getByText(/Worked until/).textContent).toMatch(/^Worked until \d{1,2}:\d{2}/);
        unmount();
        render(box({ ...FAILING, lastSuccessAt: '2020-01-05T09:40:00.000Z', lastFetchedAt: new Date().toISOString() }));
        expect(screen.getByText(/Worked until/).textContent).toMatch(/^Worked until \w{3} 5, 2020$/);
        expect(screen.getByText(/^Tried/).textContent).toBe('Tried just now');
    });

    test('a feed that never worked says so', () => {
        render(box({ ...FAILING, lastSuccessAt: null }));

        expect(screen.getByText('Never worked yet')).toBeTruthy();
    });

    test('a recovered feed with no problem left says it is back, with no button to press', () => {
        render(<FeedProblemBox subscription={{ ...FAILING, health: 'active', lastError: null }} status={null} retry={control({ kind: 'recovered' })} />);

        expect(screen.getByRole('region', { name: 'This Feed Is Back' })).toBeTruthy();
        expect(screen.getByText('Back Working').className).toContain('bg-success-fill');
        expect(screen.getByText('Its newest articles are in the list below.')).toBeTruthy();
        expect(screen.queryAllByRole('button')).toHaveLength(0);
    });

    test('a feed that is back leaves by itself after 3 seconds, but not while it is pointed at', () => {
        const onLeft = mock(() => {});

        jest.useFakeTimers();

        try {
            render(<FeedProblemBox subscription={{ ...FAILING, health: 'active', lastError: null }} status={null} retry={control({ kind: 'recovered' })} onLeft={onLeft} />);

            const card = screen.getByRole('region');

            jest.advanceTimersByTime(BACK_WORKING_MS - 100);
            fireEvent(card, new PointerEvent('pointerenter'));
            jest.advanceTimersByTime(BACK_WORKING_MS * 2);
            expect(onLeft).toHaveBeenCalledTimes(0);

            fireEvent(card, new PointerEvent('pointerleave'));
            jest.advanceTimersByTime(BACK_WORKING_MS - 100);
            expect(onLeft).toHaveBeenCalledTimes(0);

            // Pointed at once it is going: it still goes, once.
            jest.advanceTimersByTime(150);
            fireEvent(card, new PointerEvent('pointerenter'));
            fireEvent(card, new PointerEvent('pointerleave'));
            jest.advanceTimersByTime(BACK_WORKING_MS * 2);
            expect(onLeft).toHaveBeenCalledTimes(1);
        } finally {
            jest.useRealTimers();
        }
    });

    test('a pointer already on the card, from pressing Check Again, neither holds it nor starts it over', () => {
        const onLeft = mock(() => {});

        jest.useFakeTimers();

        try {
            render(<FeedProblemBox subscription={{ ...FAILING, health: 'active', lastError: null }} status={null} retry={control({ kind: 'recovered' })} onLeft={onLeft} />);

            jest.advanceTimersByTime(BACK_WORKING_MS - 100);
            fireEvent(screen.getByRole('region'), new PointerEvent('pointerleave'));
            jest.advanceTimersByTime(1000);
            expect(onLeft).toHaveBeenCalledTimes(1);
        } finally {
            jest.useRealTimers();
        }
    });

    // The card the reader saw stays as an unseen ghost that folds away, so the list below slides up rather than jumps.
    test('a recovered feed folds the broken card away as an inert, invisible ghost in the same cell, with no ids or live region', () => {
        const { container } = render(back());
        const ghost = found(container.querySelector<HTMLElement>('[inert]') ?? undefined);
        const cell = found(ghost.parentElement ?? undefined);
        const region = screen.getByRole('region');
        const label = found(document.getElementById(region.getAttribute('aria-labelledby') ?? '') ?? undefined);

        expect(ghost.classList.contains('invisible')).toBe(true);
        expect(ghost.classList.contains('h-0')).toBe(true);
        expect(ghost.textContent).toContain('This Site Is Having Problems');
        expect(ghost.querySelectorAll('[id], [aria-live]')).toHaveLength(0);
        expect(cell.classList.contains('grid')).toBe(true);
        expect([...cell.children].every((layer) => layer.classList.contains('col-start-1') && layer.classList.contains('row-start-1'))).toBe(true);
        expect(label.textContent).toBe('This Feed Is Back');
        expect(label.closest('[inert]')).toBeNull();
        expect(region.querySelectorAll('[aria-live]')).toHaveLength(0);
    });

    test('a feed broken again after a retry worked shows its problem again', () => {
        render(box(FAILING, control({ kind: 'recovered' })));

        expect(screen.getByRole('region', { name: 'This Site Is Having Problems' })).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Check Again' })).toBeTruthy();
    });

    // en-CA writes "1:13 p.m.", which already ends the sentence.
    test.each([
        ['en-CA', 'Still a no-show. We tried again at 1:13 p.m.'],
        ['en-GB', 'Still a no-show. We tried again at 13:13.'],
    ])('the time in %s ends with one full stop', (locale, text) => {
        // The reader's options are read once per page load; this test swaps them for its own and puts them back.
        const options = readerDayOptions();
        const saved = { ...options };

        Object.assign(options, { locale, timeZone: 'UTC' });

        try {
            render(box(FAILING, control({ kind: 'still-failing', triedAt: '2026-12-04T13:13:00.000Z', tries: 1 })));

            expect(retryLine().textContent).toBe(text);
        } finally {
            Object.assign(options, saved);
        }
    });

    test('the server HTML has no dates, so it never disagrees with the browser', () => {
        const html = renderToString(box(FAILING));

        expect(html).toContain('Worked until <');
        expect(html).not.toMatch(/Dec|ago/);
    });
});
