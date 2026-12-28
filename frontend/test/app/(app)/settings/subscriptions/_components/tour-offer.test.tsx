// When Subscriptions offers its tour: not to a reader who came to do a job, nor before the email notice is closed.

import { hideTour, note, press, settle, showTour } from '../../../../../helpers/tour';
import { path, search, trackNavigations } from '../../../../../helpers/navigation';
import { withDom } from '../../../../../helpers/dom';
import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, test } from 'bun:test';
import { Activity } from 'react';
import { TourNote } from '../../../../../../src/app/(app)/_components/tour-note';
import { TourOffer } from '../../../../../../src/app/(app)/settings/subscriptions/_components/tour-offer';
import { verifyDismissedCookie } from '../../../../../../src/features/auth/verify-dismissed';
import { resetMedia } from '../../../../../helpers/media';
import { CATEGORY_LIST, PREFERENCES, ReaderScreen, SUBSCRIPTION_LIST } from '../../../../../helpers/reader';

withDom();

beforeEach(() => {
    showTour();
    trackNavigations();
    path.name = '/settings/subscriptions';
});

afterEach(() => {
    hideTour();
    resetMedia();
    search.params = new URLSearchParams();
    document.cookie = verifyDismissedCookie('reader-a', 0);
});

async function open(address: string, { feeds = 3, verifyFor = null, isKnown = true }: { feeds?: number; verifyFor?: string | null; isKnown?: boolean } = {}) {
    // The front page's offer is answered, so the reader has had the email notice there since.
    const preferences = { preferences: { ...PREFERENCES.preferences, seen: ['tour-front-page' as const] } };
    const lists = { categories: CATEGORY_LIST, subscriptions: { subscriptions: SUBSCRIPTION_LIST.subscriptions.slice(0, feeds) }, preferences };
    const page = (isShown = true) => (
        <ReaderScreen lists={lists} verifyFor={verifyFor}>
            <main>
                <Activity mode={isShown ? 'visible' : 'hidden'}>
                    {isKnown ? <TourOffer /> : <TourNote page="subscriptions" />}
                    <h1 tabIndex={-1}>Subscriptions</h1>
                    <button type="button" data-tour="select-feeds">Select</button>
                </Activity>
            </main>
        </ReaderScreen>
    );

    search.params = new URLSearchParams(address);

    const { rerender } = render(page());

    await settle();

    return async (next: string, { isBack = false } = {}) => {
        if (isBack)
            rerender(page(false));

        search.params = new URLSearchParams(next);
        rerender(page());
        // A frame, and what follows from it.
        await act(() => new Promise((done) => requestAnimationFrame(done)));
        await settle();
    };
}

test.each(['', 'view=feeds', 'view=categories&sort=name'])('the page itself makes the offer (%p)', async (address) => {
    await open(address);

    expect(note()?.textContent).toContain('Lots of feeds? See how to change several at once.');
});

test.each([
    ['Move Feeds Here', 'view=feeds&into=design'],
    ['a feed’s own link', 'view=feeds&feed=s-ux'],
    ['one category’s feeds', 'view=feeds&category=design'],
    ['the feeds that need attention', 'view=feeds&status=attention'],
])('a reader who came by %s has something to do, so none is made, nor once the address is clean', async (_from, address) => {
    const at = await open(address);

    expect(note()).toBeNull();

    await at('view=feeds');
    expect(note()).toBeNull();
});

test('nor when the manager cleans the address before the first frame', async () => {
    search.params = new URLSearchParams('view=feeds&feed=s-ux');

    const page = () => (
        <ReaderScreen>
            <main>
                <TourOffer />
                <h1 tabIndex={-1}>Subscriptions</h1>
                <button type="button" data-tour="select-feeds">Select</button>
            </main>
        </ReaderScreen>
    );
    const { rerender } = render(page());

    search.params = new URLSearchParams('view=feeds');
    rerender(page());
    await act(() => new Promise((done) => requestAnimationFrame(done)));
    await settle();

    expect(note()).toBeNull();
});

test('a filter the reader sets on the page doesn’t take the offer away, but a link to a feed does', async () => {
    const at = await open('view=feeds');

    await at('view=feeds&status=pinned');
    expect(note()).not.toBeNull();

    await at('view=feeds&feed=s-ux');
    expect(note()).toBeNull();
});

test('coming back later without a job, the reader gets the offer after all', async () => {
    const at = await open('view=feeds&into=design');

    await at('', { isBack: true });
    expect(note()).not.toBeNull();

    await at('view=feeds&status=attention', { isBack: true });
    expect(note()).toBeNull();
});

test('one feed is too few', async () => {
    await open('', { feeds: 1 });

    expect(note()).toBeNull();
});

test('waits for the email notice to be closed, also before the address is known', async () => {
    await open('', { verifyFor: 'reader-a' });
    expect(note()).toBeNull();
});

test('is made once the email notice is closed', async () => {
    document.cookie = verifyDismissedCookie('reader-a');
    await open('', { verifyFor: 'reader-a', isKnown: false });

    expect(note()).not.toBeNull();
});

test('No Thanks closes it with one press, with the focus on the title', async () => {
    await open('');
    await press('No Thanks');

    expect(note()).toBeNull();
    expect(document.activeElement?.textContent).toBe('Subscriptions');
});
