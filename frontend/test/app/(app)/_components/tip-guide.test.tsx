// The small first-time tips where they stand: when one shows, what does it, what closes it for good, and what it leaves alone.

import '../../../helpers/popover';
import { bubble, bubbleTitle, hideTour, press, saved, settle, showTour } from '../../../helpers/tour';
import { path, search, trackNavigations } from '../../../helpers/navigation';
import { withDom } from '../../../helpers/dom';
import { HINTS, type Hint, type SessionUser } from '@frontpage/shared';
import { useQueryClient } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import type { ReactNode } from 'react';
import { AddFeedDialog } from '../../../../src/app/(app)/_components/add-feed-dialog';
import { FollowButton } from '../../../../src/app/(app)/_components/follow-button';
import { LayoutSwitcher } from '../../../../src/app/(app)/_components/layout-switcher';
import { TourNote } from '../../../../src/app/(app)/_components/tour-note';
import { ArriveAt } from '../../../../src/app/(app)/discover/_components/arrive-at';
import { useReaderLibrary } from '../../../../src/app/(app)/_hooks/use-reader-library';
import { useTour } from '../../../../src/app/(app)/_hooks/use-tour';
import { TIP_AFTER_MS } from '../../../../src/app/(app)/_components/tip-guide';
import { verifyDismissedCookie } from '../../../../src/features/auth/verify-dismissed';
import { sessionUserKey } from '../../../../src/lib/query/keys';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { restoreGlobals, setGlobal } from '../../../helpers/globals';
import { resetMedia, setMedia } from '../../../helpers/media';
import { CATEGORY_LIST, PREFERENCES, ReaderScreen, recordingFocus, subscription, SUBSCRIPTION_LIST } from '../../../helpers/reader';

withDom();

const PHONE = '(width < 40rem)';

const NASA = subscription('s-nasa', 'f-nasa', 'NASA', 'design');

let api: ApiStub;
let scrolled: number;
let isInSight: boolean;

beforeEach(() => {
    showTour();
    trackNavigations();

    // The moment before a tip passes at once.
    const { setTimeout: wait } = globalThis;

    setGlobal('setTimeout', (run: () => void, ms?: number) => wait(run, ms === TIP_AFTER_MS ? 0 : ms));
    scrolled = 0;
    isInSight = true;
    Object.assign(document, { elementsFromPoint: () => (isInSight ? [document.body] : []) });
    Object.assign(HTMLElement.prototype, { scrollIntoView: () => (scrolled += 1) });
    api = stubApi();
    api.answer('PATCH', '/api/preferences', ...Array.from({ length: 3 }, () => ({ body: PREFERENCES })));
    api.answer('GET', '/api/categories', ...Array.from({ length: 3 }, () => ({ body: CATEGORY_LIST })));
});

afterEach(() => {
    restoreGlobals();
    hideTour();
    resetMedia();
    search.params = new URLSearchParams();
    document.cookie = verifyDismissedCookie('reader-a', 0);
    api.restore();
});

interface Visit {
    seen?: readonly Hint[];
    verifyFor?: string | null;
    children?: ReactNode;
}

function Discover() {
    return (
        <>
            <h1 tabIndex={-1}>What Are You in the Mood For?</h1>
            <FollowButton feed={{ id: 'f-css', title: 'CSS-Tricks' }} />
            <FollowButton feed={{ id: 'f-nasa', title: 'NASA' }} />
            <FollowButton feed={{ id: 'f-quanta', title: 'Quanta' }} />
        </>
    );
}

// As search leads here: Quanta is further down than NASA.
function DiscoverByAddress() {
    return (
        <>
            <h1 tabIndex={-1}>What Are You in the Mood For?</h1>
            {[['nasa', 'NASA'], ['quanta', 'Quanta']].map(([slug, title]) => (
                <section key={slug} id={`panel-${slug}`} className="discover-panel">
                    <article data-feed={slug}>
                        <div className="discover-follow"><FollowButton feed={{ id: `f-${slug}`, title: title! }} /></div>
                    </article>
                </section>
            ))}
            <ArriveAt />
        </>
    );
}

// Settings › Account, once a new email is confirmed.
function ChangeEmail() {
    const client = useQueryClient();

    return <button type="button" onClick={() => client.setQueryData<SessionUser>(sessionUserKey('reader-a'), { emailVerified: true } as SessionUser)}>Change Email</button>;
}

function List({ title, scope }: { title: string; scope: { kind: 'category' | 'feed'; id: string; slug: string } }) {
    return (
        <>
            <h1 tabIndex={-1}>{title}</h1>
            <LayoutSwitcher scope={scope} />
            <span data-tour="page-menu"><button type="button">Actions</button><div popover="auto" data-testid="page-actions" /></span>
        </>
    );
}

function AddFeed() {
    return <AddFeedDialog library={useReaderLibrary(recordingFocus().focus).library} categoryId={null} onClosed={() => {}} />;
}

function TakeTheTour() {
    const { takeTour } = useTour();

    return <button type="button" onClick={takeTour}>Take the Tour</button>;
}

const PAGES: Record<string, () => ReactNode> = {
    '/discover': () => (search.params.has('feed') ? <DiscoverByAddress /> : <Discover />),
    '/category/design': () => <List title="Design" scope={{ kind: 'category', id: 'design', slug: 'design' }} />,
    '/category/film': () => <List title="Film" scope={{ kind: 'category', id: 'film', slug: 'film' }} />,
    '/feed/f-css': () => <List title="CSS-Tricks" scope={{ kind: 'feed', id: 'f-css', slug: 'f-css' }} />,
    '/discover/nasa/x7Kp2mQa': () => (
        <>
            <h1>An Article</h1>
            <FollowButton feed={{ id: 'f-nasa', title: 'NASA' }} />
        </>
    ),
    '/all': () => (
        <>
            <TourNote page="front-page" />
            <h1 tabIndex={-1}>Front Page</h1>
            <span data-tour="search">Search</span>
        </>
    ),
};

async function visit(address: string, { seen = [], verifyFor = null, children }: Visit = {}) {
    const preferences = { preferences: { ...PREFERENCES.preferences, seen: [...seen] } };
    const lists = { categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST, preferences };
    const page = (extra: ReactNode) => (
        <ReaderScreen lists={lists} verifyFor={verifyFor}>
            <input aria-label="Name" />
            <main>{PAGES[path.name]?.()}</main>
            {extra}
        </ReaderScreen>
    );

    async function show(next: string, extra: ReactNode = children) {
        path.name = next;
        window.history.replaceState(null, '', next);
        rerender(page(extra));
        await later();
    }

    path.name = address;
    window.history.replaceState(null, '', address);

    const { rerender } = render(page(children));

    await later();

    return { show };
}

// Until the page has settled, and the tip has come.
const later = () => act(() => Bun.sleep(30));
const text = () => bubble()?.textContent ?? '';
const isShown = () => bubble()?.parentElement?.hasAttribute('data-away') === false;

function setInSight(value: boolean) {
    isInSight = value;
    act(() => void window.dispatchEvent(new Event('scroll')));
}

const button = (name: string) => screen.getByRole('button', { name: new RegExp(name) });

describe('where a new reader comes for the first time', () => {
    test.each([
        ['/discover', 'Found Something Good?', 'Press Follow and its new articles show up on your front page.', 'tip-discover', 'Follow'],
        ['/category/design', 'Give Design Its Own Look', 'Pick a layout here and only Design changes.', 'tip-category', 'List'],
        ['/feed/f-css', 'Not Quite Right?', 'to move this feed, rename it or unsubscribe.', 'tip-feed', 'Actions'],
    ])('%s has its tip, and Got It closes it for good, with the focus on what it was about', async (address, title, words, hint, focused) => {
        const at = await visit(address);

        // The guide's code comes in for the first one.
        await waitFor(() => expect(bubbleTitle()).toBe(title));
        expect(text()).toContain(words);
        expect(text()).not.toContain('End Tour');

        await press('Got It');
        expect(bubble()).toBeNull();
        expect(saved(api) as string[]).toEqual([hint]);
        expect(document.activeElement?.textContent).toContain(focused);

        await at.show('/all');
        await at.show(address);
        expect(bubble()).toBeNull();
    });

    test('it takes no focus and moves no page', async () => {
        await visit('/discover');

        expect(isShown()).toBe(true);
        expect(bubble()?.contains(document.activeElement)).toBe(false);
        expect(scrolled).toBe(0);
    });

    test('it waits until its control is in sight, and goes with it', async () => {
        isInSight = false;
        await visit('/discover');
        expect(isShown()).toBe(false);

        setInSight(true);
        expect(isShown()).toBe(true);

        setInSight(false);
        expect(isShown()).toBe(false);
        expect(scrolled).toBe(0);
    });

    test('Escape closes it too', async () => {
        await visit('/feed/f-css');
        await act(async () => void fireEvent.keyDown(document.body, { key: 'Escape' }));

        expect(bubble()).toBeNull();
        expect(saved(api)).toEqual(['tip-feed']);
    });

    test('it doesn’t start while the reader is typing', async () => {
        const at = await visit('/all', { seen: ['tour-front-page'] });

        act(() => screen.getByRole('textbox', { name: 'Name' }).focus());
        await at.show('/discover');
        expect(bubble()).toBeNull();

        act(() => screen.getByRole('textbox', { name: 'Name' }).blur());
        await later();
        expect(bubbleTitle()).toBe('Found Something Good?');
    });

    test('it stays closed for this visit when the account could not be told', async () => {
        api.restore();
        api = stubApi();
        api.answer('PATCH', '/api/preferences', { status: 500, body: { error: { code: 'internal', message: '', retryable: true } } });

        const at = await visit('/feed/f-css');

        await press('Got It');
        await at.show('/all');
        await at.show('/feed/f-css');

        expect(bubble()).toBeNull();
    });

    test('says Tap on a touch screen', async () => {
        setMedia('(pointer: coarse)', true);
        await visit('/discover');

        expect(text()).toContain('Tap Follow');
    });
});

describe('on Discover', () => {
    test('it points at a Follow, not at a feed the reader has already', async () => {
        await visit('/discover');
        await press('Got It');

        expect(document.activeElement?.textContent).toContain('NASA');
    });

    test('coming from search, it points at the Follow the reader was brought to', async () => {
        const at = await visit('/all', { seen: ['tour-front-page'] });

        search.params = new URLSearchParams({ feed: 'quanta' });
        await at.show('/discover');
        expect(bubbleTitle()).toBe('Found Something Good?');
        expect(button('Quanta').hasAttribute('data-hinted')).toBe(true);

        await press('Got It');
        expect(document.activeElement?.textContent).toContain('Quanta');
    });

    test('a follow that fails did nothing: the tip comes back, and isn’t saved as seen', async () => {
        api.answer('POST', '/api/subscriptions/catalogue', { status: 500, body: { error: { code: 'internal', message: '', retryable: true } }, held: true });
        api.answer('GET', '/api/subscriptions', { body: SUBSCRIPTION_LIST });
        await visit('/discover');

        await act(async () => button('NASA').click());
        await later();
        expect(bubble()).toBeNull();
        expect(saved(api)).toEqual([]);

        await act(async () => api.release());
        await later();
        expect(bubbleTitle()).toBe('Found Something Good?');
        expect(button('NASA').hasAttribute('data-hinted')).toBe(true);
        expect(saved(api)).toEqual([]);
    });

    test.each([['/discover'], ['/discover/nasa/x7Kp2mQa']])('following a feed at %s does what it says', async (address) => {
        api.answer('POST', '/api/subscriptions/catalogue', { body: { subscriptions: [NASA], newCategoryIds: [], newSubscriptionIds: ['s-nasa'] } });

        const at = await visit(address);

        await act(async () => button('NASA').click());
        await settle();
        expect(bubble()).toBeNull();
        expect(saved(api)).toEqual(['tip-discover']);

        await at.show('/all');
        await at.show('/discover');
        expect(bubble()).toBeNull();
    });
});

describe('on a category', () => {
    test('closing it in one closes it in all of them', async () => {
        const at = await visit('/category/design');

        await press('Got It');
        await at.show('/category/film');

        expect(bubble()).toBeNull();
    });

    test('picking a layout does what it says, going to another category doesn’t', async () => {
        const at = await visit('/category/design');

        await at.show('/category/film');
        expect(bubbleTitle()).toBe('Give Film Its Own Look');
        expect(saved(api)).toEqual([]);

        api.answer('PATCH', '/api/categories/film', { body: { category: { ...CATEGORY_LIST.categories[1], layout: 'cards' } } });
        await act(async () => screen.getByRole('radio', { name: 'Cards' }).click());
        await settle();

        expect(bubble()).toBeNull();
        expect(saved(api)).toEqual(['tip-category']);
    });

    test('on a phone it points at ⋯, and a look into that isn’t picking a layout', async () => {
        setMedia(PHONE, true);
        setMedia('(pointer: coarse)', true);
        await visit('/category/design');
        expect(text()).toContain('to pick a layout just for Design.');

        act(() => screen.getByTestId('page-actions').showPopover());
        await settle();
        expect(isShown()).toBe(false);

        act(() => screen.getByTestId('page-actions').hidePopover());
        await settle();
        expect(isShown()).toBe(true);
    });
});

test('on a feed, opening ⋯ does what it says', async () => {
    await visit('/feed/f-css');
    act(() => screen.getByTestId('page-actions').showPopover());
    await settle();

    expect(bubble()).toBeNull();
    expect(saved(api)).toEqual(['tip-feed']);
});

describe('in Add Feed', () => {
    const address = () => screen.getByRole('textbox', { name: 'Address or topic' });

    test('it stands in the dialog, leaves the focus in the field and goes at the first letter', async () => {
        await visit('/all', { seen: ['tour-front-page'], children: <AddFeed /> });

        expect(bubbleTitle()).toBe('Not on Discover?');
        expect(bubble()?.closest('dialog') === screen.getByRole('dialog', { name: 'Add a Feed' })).toBe(true);
        expect(document.activeElement === address()).toBe(true);

        fireEvent.input(address(), { target: { value: 'c' } });
        await settle();
        expect(bubble()).toBeNull();
        expect(saved(api)).toEqual(['tip-add-feed']);
        expect(document.activeElement === address()).toBe(true);
    });

    test('Got It goes back to the field', async () => {
        await visit('/all', { seen: ['tour-front-page'], children: <AddFeed /> });
        await press('Got It');

        expect(bubble()).toBeNull();
        expect(document.activeElement === address()).toBe(true);
    });

    test('it goes before the page’s own, which comes once the dialog is closed', async () => {
        const at = await visit('/category/design', { children: <AddFeed /> });

        expect(bubbleTitle()).toBe('Not on Discover?');

        await at.show('/category/design', null);
        expect(bubbleTitle()).toBe('Give Design Its Own Look');
        expect(saved(api)).toEqual([]);
    });

    test('there is none on a phone: the line under the field says the same', async () => {
        setMedia(PHONE, true);
        await visit('/all', { seen: ['tour-front-page'], children: <AddFeed /> });
        expect(bubble()).toBeNull();

        fireEvent.input(address(), { target: { value: 'c' } });
        await settle();
        expect(saved(api)).toEqual([]);
    });
});

describe('one at a time', () => {
    test('no tip while a tour shows, on any page', async () => {
        const at = await visit('/all', { children: <TakeTheTour /> });

        await press('Take the Tour');
        await waitFor(() => expect(bubbleTitle()).toBe('Jump Anywhere'));

        await at.show('/all', <><TakeTheTour /><AddFeed /></>);
        expect(bubbleTitle()).not.toBe('Not on Discover?');
    });

    test('the email notice goes first once the reader has had it, until it is closed', async () => {
        const at = await visit('/discover', { verifyFor: 'reader-a', seen: ['tour-front-page'] });

        expect(bubble()).toBeNull();

        document.cookie = verifyDismissedCookie('reader-a');
        await at.show('/category/design');
        expect(bubbleTitle()).toBe('Give Design Its Own Look');
    });

    test('nor does it wait for one who has verified by changing the email in Settings', async () => {
        const at = await visit('/all', { seen: ['tour-front-page'], verifyFor: 'reader-a', children: <ChangeEmail /> });

        await press('Change Email');
        await at.show('/category/design');

        expect(bubbleTitle()).toBe('Give Design Its Own Look');
    });

    test('a reader from before the release sees Discover’s alone', async () => {
        const at = await visit('/category/design', { seen: HINTS.filter((hint) => hint !== 'tip-discover') });

        expect(bubble()).toBeNull();

        await at.show('/feed/f-css');
        expect(bubble()).toBeNull();

        await at.show('/all', <AddFeed />);
        expect(bubble()).toBeNull();
        expect(screen.queryByRole('region', { name: 'Tour' })).toBeNull();

        await at.show('/discover', null);
        expect(bubbleTitle()).toBe('Found Something Good?');
    });
});
