// The add-feed dialog: its start, searching, Stop and Escape, an empty address, a feed already followed, refusals, a new
// category, the card (Undo, Add another, Start reading and the heading it focuses, the feeds handed back on close), a
// topic in place of an address, and a broken feed's replace, handed back on close only after a feed is added.

import '../../../helpers/navigation';
import { nameIgnoringSpaces, withDom } from '../../../helpers/dom';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, setSystemTime, spyOn, test } from 'bun:test';
import { AddFeedDialog, type AddedFeed } from '../../../../src/app/(app)/_components/add-feed-dialog';
import { ShellFeedback } from '../../../../src/app/(app)/_components/shell-feedback';
import { useReaderLibrary } from '../../../../src/app/(app)/_hooks/use-reader-library';
import type { FeedReplace } from '../../../../src/app/(app)/_lib/replace-feed';
import { ShellToastHost } from '../../../../src/components/app-shell/shell-toast';
import { announcementText, useFeedback } from '../../../../src/components/feedback/feedback-store';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { restoreGlobals, setGlobal } from '../../../helpers/globals';
import { path, trackNavigations } from '../../../helpers/navigation';
import { CATEGORY_LIST, found, navigations, ReaderScreen, recordingFocus, subscription } from '../../../helpers/reader';

withDom();

const NNG = { ...subscription('s-nng', 'f-nng', 'NN/g latest articles', 'design'), description: 'UX research and training' };
const COUNTS = { total: { items: 30, unread: 30 }, categories: [], feeds: [{ feedId: 'f-nng', categoryId: 'design', items: 20, unread: 20 }] };
const FIRST_PAGE = { items: [{ sortAt: '2026-12-04T18:00:00.000Z' }], nextCursor: null, asOf: '2026-12-05T10:00:00.000Z' };

let api: ApiStub;
let closed: AddedFeed[][];
// The replace each close handed back, if any.
let replaced: (FeedReplace | undefined)[];

beforeEach(() => {
    api = stubApi();
    closed = [];
    replaced = [];
    trackNavigations();
    // Adding a feed reloads the categories (their counts changed).
    api.answer('GET', '/api/categories', ...Array.from({ length: 5 }, () => ({ body: CATEGORY_LIST })));
});

afterEach(() => {
    restoreGlobals();
    setSystemTime();
    api.restore();
    path.name = '/all';
});

// CSS-Tricks's box: its Add new address… offers to replace it.
const REPLACES = { subscriptionId: 's-css', title: 'CSS-Tricks' };

function Dialog({ categoryId, startAddress, replaces }: { categoryId?: string | null; startAddress?: string; replaces?: typeof REPLACES }) {
    const library = useReaderLibrary(recordingFocus().focus).library;
    // What the shell's announcer would read out.
    const said = useFeedback(announcementText).trim();

    return (
        <>
            <AddFeedDialog
                library={library}
                categoryId={categoryId}
                startAddress={startAddress}
                replaces={replaces}
                onClosed={(added, replace) => {
                    closed.push(added);
                    replaced.push(replace);
                }}
            />
            <output data-testid="said">{said}</output>
        </>
    );
}

function open(categoryId?: string | null, startAddress?: string, replaces?: typeof REPLACES) {
    return render(<Dialog categoryId={categoryId} startAddress={startAddress} replaces={replaces} />, { wrapper: ReaderScreen });
}

// Its label says what it takes: only an address when it replaces a broken feed.
const address = () => screen.getByLabelText<HTMLInputElement>(/^(?:Address or topic|Site or feed address)$/);
const category = () => screen.getByLabelText<HTMLSelectElement>('Category');
const button = (name: string | RegExp) => screen.getByRole('button', { name });

const said = () => screen.getByTestId('said').textContent;
const replaceBox = () => screen.queryByRole<HTMLInputElement>('checkbox', { name: /^Replace CSS-Tricks/ });

const SLOW = 'Some sites are slow. Still looking.';

function answerAdded() {
    api.answer('POST', '/api/subscriptions', { status: 201, body: { subscription: NNG, foundOn: null } });
    api.answer('GET', '/api/items/counts', ...Array.from({ length: 2 }, () => ({ body: COUNTS })));
    api.answer('GET', '/api/items', ...Array.from({ length: 2 }, () => ({ body: FIRST_PAGE })));
}

// Enter pressed in the address: focus never leaves it.
async function addFeedWithEnter(url: string) {
    fireEvent.change(address(), { target: { value: url } });
    address().focus();
    await act(async () => fireEvent.submit(found(address().form ?? undefined)));
}

// A click on Add feed, which (in a browser) moves focus to the button.
async function addFeed(url: string) {
    fireEvent.change(address(), { target: { value: url } });
    button('Add Feed').focus();
    await act(async () => fireEvent.click(button('Add Feed')));
}

describe('AddFeedDialog', () => {
    test('opens on the category it was given, focused on the address, with Uncategorized last', () => {
        open('design');

        expect(screen.getByRole('dialog', { name: 'Add a Feed' })).toBeTruthy();
        expect(document.activeElement).toBe(address());
        expect(category().value).toBe('design');
        expect(Array.from(category().options, (option) => option.text)).toEqual(['Design', 'Film', 'Uncategorized', 'New category…']);
    });

    test('with no category given, opens on the page\'s: a category\'s, a feed\'s own; none on an article or All Items', () => {
        const startsOn = (pathname: string) => {
            path.name = pathname;

            const { unmount } = open();
            const value = category().value;

            unmount();

            return value;
        };

        expect(startsOn('/category/film')).toBe('film');
        expect(startsOn('/feed/f-css')).toBe('design');
        expect(startsOn('/category/uncategorized')).toBe('');
        expect(startsOn('/category/film/x7Kp2mQa')).toBe('');
        expect(startsOn('/all')).toBe('');
    });

    // A broken feed's Add new address… fills in its site: selected, so a pasted address replaces it, and never sent by itself.
    test('opens with a start address selected in the field, and sends nothing until asked', () => {
        open('design', 'https://css-tricks.com');

        expect(address().value).toBe('https://css-tricks.com');
        expect(document.activeElement).toBe(address());
        expect([address().selectionStart, address().selectionEnd]).toEqual([0, 'https://css-tricks.com'.length]);
        expect(api.requests.filter((request) => request.method === 'POST')).toHaveLength(0);
    });

    // The likely answer: the site still lists the broken feed, which the reader follows.
    test('a start address whose feed is already followed says so, locks the category and adds nothing', async () => {
        api.answer('POST', '/api/subscriptions', { status: 409, body: { error: { code: 'already_subscribed', message: '', retryable: false, subscriptionId: 's-css' } } });
        open('design', 'https://css-tricks.com');

        button('Add Feed').focus();
        await act(async () => fireEvent.click(button('Add Feed')));

        expect(api.requests.find((request) => request.method === 'POST')?.body).toEqual({ url: 'https://css-tricks.com', categoryId: 'design' });
        expect(screen.getByText(/You already follow this, filed under/).textContent).toContain('Design');
        expect(category().disabled).toBe(true);
        expect(button('Open Feed')).toBeTruthy();
        expect(screen.queryByRole('button', { name: /Start Reading/ })).toBeNull();
    });

    test('searching locks the address and category; Stop ends the search and keeps the form and its address', async () => {
        api.answer('POST', '/api/subscriptions', { held: true, status: 201, body: { subscription: NNG, foundOn: null } });
        open(null);

        await addFeed('nngroup.com');

        expect(address().readOnly).toBe(true);
        expect(category().disabled).toBe(true);
        expect(button(/Finding the Feed/).getAttribute('aria-busy')).toBe('true');

        await act(async () => fireEvent.click(button('Stop')));
        // The answer that comes anyway is dropped: the request was aborted.
        await act(async () => api.release());

        expect(address().value).toBe('nngroup.com');
        expect(address().readOnly).toBe(false);
        expect(button('Add Feed')).toBeTruthy();
        expect(document.activeElement).toBe(address());
        expect(said()).toBe('Stopped.');
        expect(closed).toEqual([]);

        await act(async () => fireEvent.click(button('Cancel')));

        expect(closed).toEqual([[]]);
    });

    test('the first Escape while searching stops, as Stop does; without a search, Escape closes', async () => {
        api.answer('POST', '/api/subscriptions', { held: true, status: 201, body: { subscription: NNG, foundOn: null } });
        open(null);

        await addFeed('nngroup.com');

        const escape = () => fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));

        expect(escape()).toBe(false);
        await act(async () => api.release());
        expect(button('Add Feed')).toBeTruthy();

        expect(escape()).toBe(true);
    });

    test.each([
        ['closed', () => fireEvent(screen.getByRole('dialog'), new Event('close'))],
        ['left', (view: ReturnType<typeof open>) => view.rerender(<p>Elsewhere</p>)],
    ])('%s while it searches, the search stops: nothing is added after the reader gave up', async (_, leave) => {
        const stopped = spyOn(AbortController.prototype, 'abort');

        api.answer('POST', '/api/subscriptions', { held: true, status: 201, body: { subscription: NNG, foundOn: null } });

        const view = open(null);

        await addFeed('nngroup.com');
        stopped.mockClear();
        await act(async () => void leave(view));
        expect(stopped).toHaveBeenCalledTimes(1);
        stopped.mockRestore();

        await act(async () => api.release());
        expect(screen.queryByRole('heading', { name: 'NN/g latest articles' })).toBeNull();
    });

    test('a search that takes long says so', async () => {
        let isSlow: () => void = () => {};
        const { setTimeout: later } = globalThis;

        // Only the 8 seconds are run by hand.
        setGlobal('setTimeout', (run: () => void, wait?: number) => (wait === 8_000 ? ((isSlow = run), 0) : later(run, wait)));
        api.answer('POST', '/api/subscriptions', { held: true, status: 422, body: { error: { code: 'no_feed_found', message: '', retryable: false } } });
        open(null);

        await addFeed('nngroup.com');
        expect(screen.queryByText(SLOW)).toBeNull();
        act(() => isSlow());
        expect(screen.getByText(SLOW)).toBeTruthy();

        await act(async () => api.release());
        expect(screen.queryByText(SLOW)).toBeNull();
    });

    test('an empty address asks for one, without a request', async () => {
        open(null);

        await addFeedWithEnter('   ');

        expect(address().getAttribute('aria-invalid')).toBe('true');
        expect(said()).toBe('Paste a site’s or feed’s address first.');
        expect(api.requests.filter((request) => request.method === 'POST')).toHaveLength(0);
    });

    test('a feed already followed: says where it is filed, and the main button opens it instead', async () => {
        api.answer('POST', '/api/subscriptions', { status: 409, body: { error: { code: 'already_subscribed', message: '', retryable: false, subscriptionId: 's-css' } } });
        open(null);

        await addFeed('css-tricks.com');

        expect(screen.getByText(/You already follow this, filed under/).textContent).toContain('Design');
        expect(document.activeElement).toBe(address());
        // Open feed doesn't move it: the select shows where it is filed, locked.
        expect(category().value).toBe('design');
        expect(category().disabled).toBe(true);

        await act(async () => fireEvent.click(button('Open Feed')));

        expect(navigations).toEqual(['/feed/f-css']);
        expect(closed).toEqual([[]]);
    });

    test('changing the address after "already followed" offers Add feed again', async () => {
        api.answer('POST', '/api/subscriptions', { status: 409, body: { error: { code: 'already_subscribed', message: '', retryable: false, subscriptionId: 's-css' } } });
        open(null);

        await addFeed('css-tricks.com');
        fireEvent.change(address(), { target: { value: 'sidebar.io' } });

        expect(button('Add Feed')).toBeTruthy();
        // The reader's own choice is back (Uncategorized here), and can be changed again.
        expect(category().value).toBe('');
        expect(category().disabled).toBe(false);
        expect(screen.queryByText(/You already follow this/)).toBeNull();
    });

    test('a refusal shows under the address, names the site, and Add feed stays ready to try again', async () => {
        api.answer(
            'POST',
            '/api/subscriptions',
            { status: 422, body: { error: { code: 'not_a_feed', message: '', retryable: false } } },
            { status: 201, body: { subscription: NNG, foundOn: null } },
        );
        api.answer('GET', '/api/items/counts', { body: COUNTS });
        api.answer('GET', '/api/items', { body: FIRST_PAGE });
        open(null);

        await addFeed('https://www.example.com/blog');

        expect(screen.getByText(/has no feed\./).textContent).toBe('example.com has no feed. How to Find One?');
        expect(address().getAttribute('aria-invalid')).toBe('true');
        expect(button('Add Feed').hasAttribute('disabled')).toBe(false);

        await addFeed('https://www.example.com/feed');

        expect(api.requests.filter((request) => request.method === 'POST')).toHaveLength(2);
    });

    test('no feed: "How to find one?" opens the help under the address, focus stays on it, and a new address closes it', async () => {
        api.answer('POST', '/api/subscriptions', { status: 422, body: { error: { code: 'not_a_feed', message: '', retryable: false } } });
        open(null);

        await addFeed('example.com');

        const toggle = button('How to Find One?');

        expect(toggle.getAttribute('aria-expanded')).toBe('false');

        toggle.focus();
        await act(async () => fireEvent.click(toggle));

        expect(toggle.getAttribute('aria-expanded')).toBe('true');
        expect(document.getElementById(toggle.getAttribute('aria-controls') ?? '')?.textContent).toMatch(/^Look for an RSS or Atom icon/);
        expect(document.activeElement).toBe(toggle);
        // The site typed, to look for its feed link in another tab.
        expect(screen.getByRole('link', { name: 'Open example.com ↗ (opens in a new tab)' }).getAttribute('href')).toBe('https://example.com');

        fireEvent.change(address(), { target: { value: 'example.com/blog' } });

        expect(screen.queryByText(/^Look for an RSS or Atom icon/)).toBeNull();
        expect(screen.queryByText(/has no feed/)).toBeNull();
        expect(address().getAttribute('aria-invalid')).toBeNull();
    });

    test('a refused address: "What Works?" opens what to try instead', async () => {
        api.answer('POST', '/api/subscriptions', { status: 400, body: { error: { code: 'blocked_url', message: '', retryable: false } } });
        open(null);

        await addFeed('http://192.168.1.20/news');

        const toggle = button('What Works?');

        expect(screen.getByText(/We can’t open this address\./)).toBeTruthy();
        await act(async () => fireEvent.click(toggle));
        expect(document.getElementById(toggle.getAttribute('aria-controls') ?? '')?.textContent).toMatch(/^Try a site anyone can visit, like example\.com\./);
    });

    test('a problem with nothing to look up offers no help', async () => {
        api.answer('POST', '/api/subscriptions', { status: 502, body: { error: { code: 'timeout', message: '', retryable: true } } });
        open(null);

        await addFeed('example.com');

        expect(screen.getByText(/took too long/)).toBeTruthy();
        expect(screen.queryByRole('button', { name: /How to Find One|What Works/ })).toBeNull();
    });

    test('Enter in the address: a refusal is read out, since focus never left the field', async () => {
        api.answer('POST', '/api/subscriptions', { status: 422, body: { error: { code: 'not_a_feed', message: '', retryable: false } } });
        open(null);

        await addFeedWithEnter('example.com');

        expect(said()).toBe('example.com has no feed.');
        expect(document.activeElement).toBe(address());
    });

    test('Enter in the address: a feed already followed is read out too', async () => {
        api.answer('POST', '/api/subscriptions', { status: 409, body: { error: { code: 'already_subscribed', message: '', retryable: false, subscriptionId: 's-css' } } });
        open(null);

        await addFeedWithEnter('css-tricks.com');

        expect(said()).toBe('You already follow this, filed under Design.');
    });

    test('the Add feed button: focus moves back to the field, which reads the note, so nothing is announced twice', async () => {
        api.answer('POST', '/api/subscriptions', { status: 422, body: { error: { code: 'not_a_feed', message: '', retryable: false } } });
        open(null);

        await addFeed('example.com');

        expect(said()).toBe('');
        expect(document.activeElement).toBe(address());
    });

    test('a new feed: the card says what was added and where, then Add another brings the form back on the same category', async () => {
        api.answer('POST', '/api/subscriptions', { status: 201, body: { subscription: NNG, foundOn: 'https://www.nngroup.com/' } });
        api.answer('GET', '/api/items/counts', { body: COUNTS });
        api.answer('GET', '/api/items', { body: FIRST_PAGE });
        open('design');

        await addFeed('nngroup.com');

        expect(screen.getByRole('heading', { level: 2, name: 'NN/g latest articles' })).toBeTruthy();
        expect(screen.getByText(/Added to your feeds,/).textContent).toBe('Added to your feeds, filed under Design.');
        expect(screen.getByText('UX research and training')).toBeTruthy();
        await waitFor(() => expect(screen.getByText(/20 articles · latest/).textContent).toMatch(/^20 articles · latest [^·]+\u00a0· Undo$/));
        expect(document.activeElement).toBe(button(/Start Reading/));

        await act(async () => fireEvent.click(button('Add Another Feed')));

        expect(address().value).toBe('');
        expect(category().value).toBe('design');
        expect(document.activeElement).toBe(address());
    });

    test('Done closes the card and hands back the feed added', async () => {
        api.answer('POST', '/api/subscriptions', { status: 201, body: { subscription: NNG, foundOn: null } });
        api.answer('GET', '/api/items/counts', { body: COUNTS });
        api.answer('GET', '/api/items', { body: FIRST_PAGE });
        open(null);

        await addFeed('nngroup.com');
        await act(async () => fireEvent.click(button('Done')));

        expect(navigations).toEqual([]);
        expect(closed).toEqual([[{ feedId: 'f-nng', categoryId: 'design' }]]);
    });

    test('Start reading opens the new feed and hands back the feeds added', async () => {
        api.answer('POST', '/api/subscriptions', { status: 201, body: { subscription: NNG, foundOn: null } });
        api.answer('GET', '/api/items/counts', { body: COUNTS });
        api.answer('GET', '/api/items', { body: FIRST_PAGE });
        open(null);

        await addFeed('https://www.nngroup.com/feed/rss/');
        await act(async () => fireEvent.click(button(/Start Reading/)));

        expect(navigations).toEqual(['/feed/f-nng']);
        expect(closed).toEqual([[{ feedId: 'f-nng', categoryId: 'design' }]]);
    });

    test('Start reading focuses the feed page’s heading once it is there', async () => {
        api.answer('POST', '/api/subscriptions', { status: 201, body: { subscription: NNG, foundOn: null } });
        api.answer('GET', '/api/items/counts', { body: COUNTS });
        api.answer('GET', '/api/items', { body: FIRST_PAGE });

        // happy-dom runs animation frames only once the test is idle, which waitFor never is: frames run on a timer here.
        setGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => Number(setTimeout(() => callback(performance.now()), 16)));
        open(null);

        await addFeed('nngroup.com');
        await act(async () => fireEvent.click(button(/Start Reading/)));

        // The feed's page arrives a moment later.
        const page = document.createElement('main');

        page.innerHTML = '<h1 tabindex="-1">NN/g latest articles</h1>';
        document.body.append(page);
        history.replaceState(null, '', '/feed/f-nng');

        // A boolean, not the elements: formatting a happy-dom element for a failed check can block the event loop for seconds.
        await waitFor(() => expect(document.activeElement === page.querySelector('h1')).toBe(true));
        page.remove();
        history.replaceState(null, '', '/all');
    });

    test('Undo takes the feed back and returns to the form with its address', async () => {
        api.answer('POST', '/api/subscriptions', { status: 201, body: { subscription: NNG, foundOn: null } });
        api.answer('GET', '/api/items/counts', ...Array.from({ length: 2 }, () => ({ body: COUNTS })));
        api.answer('GET', '/api/items', ...Array.from({ length: 2 }, () => ({ body: FIRST_PAGE })));
        api.answer('POST', '/api/subscriptions/delete', { body: { undo: null } });
        open(null);

        await addFeed('nngroup.com');
        await act(async () => fireEvent.click(button('Undo, remove NN/g latest articles')));

        expect(api.requests.find((request) => request.path === '/api/subscriptions/delete')?.body).toEqual({ ids: ['s-nng'] });
        expect(address().value).toBe('nngroup.com');
        expect(document.activeElement).toBe(address());
        expect(said()).toBe('Removed NN/g latest articles.');

        await act(async () => fireEvent.click(button('Cancel')));

        expect(closed).toEqual([[]]);
    });

    test('pressed twice, Undo asks once', async () => {
        answerAdded();
        api.answer('POST', '/api/subscriptions/delete', { held: true, body: { undo: null } });
        open(null);

        await addFeed('nngroup.com');
        await act(async () => {
            fireEvent.click(button('Undo, remove NN/g latest articles'));
            fireEvent.click(button('Undo, remove NN/g latest articles'));
        });
        await act(async () => api.release());

        expect(api.requests.filter((request) => request.path === '/api/subscriptions/delete')).toHaveLength(1);
        expect(said()).toBe('Removed NN/g latest articles.');
    });

    test('Undo that fails keeps the card and says why', async () => {
        api.answer('POST', '/api/subscriptions', { status: 201, body: { subscription: NNG, foundOn: null } });
        api.answer('GET', '/api/items/counts', { body: COUNTS });
        api.answer('GET', '/api/items', { body: FIRST_PAGE });
        api.answer('POST', '/api/subscriptions/delete', { networkError: true });
        open(null);

        await addFeed('nngroup.com');
        await act(async () => fireEvent.click(button('Undo, remove NN/g latest articles')));

        expect(screen.getByRole('heading', { level: 2, name: 'NN/g latest articles' })).toBeTruthy();
        expect(said()).toMatch(/^Couldn’t remove it\. /);
    });

    test('New category…: creates it with its color, then adds the feed there', async () => {
        const MUSIC = { id: 'music', slug: 'music', name: 'Music', color: 'leaf', position: 2, pinPosition: null, unread: 0 };

        api.answer('POST', '/api/categories', { status: 201, body: { category: MUSIC } });
        api.answer('POST', '/api/subscriptions', { status: 201, body: { subscription: { ...NNG, categoryId: 'music' }, foundOn: null } });
        api.answer('GET', '/api/items/counts', { body: COUNTS });
        api.answer('GET', '/api/items', { body: FIRST_PAGE });
        open(null);

        fireEvent.change(category(), { target: { value: 'new' } });
        fireEvent.change(screen.getByLabelText('Category name'), { target: { value: 'Music' } });
        // As the arrow keys check it: no pointer press, and in this form that is the choice.
        fireEvent.click(screen.getByRole('radio', { name: 'Leaf' }));
        await addFeed('nngroup.com');

        expect(api.requests.find((request) => request.path === '/api/categories' && request.method === 'POST')?.body).toEqual({ name: 'Music', color: 'leaf' });
        expect(api.requests.find((request) => request.path === '/api/subscriptions' && request.method === 'POST')?.body).toEqual({ url: 'nngroup.com', categoryId: 'music' });
        // (The categories reloaded after the add are the fixture's, without Music, so the card's own line can't show it.)
        expect(said()).toBe('Added NN/g latest articles, filed under Music.');
    });

    test('New category…: a name already used is refused on its field, without a request', async () => {
        open(null);

        fireEvent.change(category(), { target: { value: 'new' } });
        fireEvent.change(screen.getByLabelText('Category name'), { target: { value: 'design' } });
        await addFeed('nngroup.com');

        expect(screen.getByLabelText('Category name').getAttribute('aria-invalid')).toBe('true');
        expect(document.activeElement).toBe(screen.getByLabelText('Category name'));
        expect(api.requests.filter((request) => request.method === 'POST')).toHaveLength(0);
    });

    test('New category…: typing after a refused name leaves the focus in it', async () => {
        open(null);

        fireEvent.change(category(), { target: { value: 'new' } });

        const name = screen.getByLabelText('Category name');

        fireEvent.change(name, { target: { value: 'design' } });
        await addFeed('nngroup.com');
        await act(async () => void fireEvent.change(name, { target: { value: 'design t' } }));

        expect(name.getAttribute('aria-invalid')).toBeNull();
        expect(document.activeElement === name).toBe(true);
    });

    test('New category…: when the feed then fails, the category stays and the note says so', async () => {
        const MUSIC = { id: 'music', slug: 'music', name: 'Music', color: 'leaf', position: 2, pinPosition: null, unread: 0 };

        api.answer('POST', '/api/categories', { status: 201, body: { category: MUSIC } });
        api.answer('POST', '/api/subscriptions', { status: 422, body: { error: { code: 'not_a_feed', message: '', retryable: false } } });
        open(null);

        fireEvent.change(category(), { target: { value: 'new' } });
        fireEvent.change(screen.getByLabelText('Category name'), { target: { value: 'Music' } });
        await addFeedWithEnter('example.com');

        expect(said()).toBe('Created Music. example.com has no feed.');
        expect(category().value).toBe('music');
        expect(screen.queryByLabelText('Category name')).toBeNull();
    });

    test('"found on" shows only when the feed came from another site than the one typed', async () => {
        api.answer('POST', '/api/subscriptions', { status: 201, body: { subscription: NNG, foundOn: 'https://www.nngroup.com/' } });
        // Each add and the Undo reload the counts and the feed's first page.
        api.answer('GET', '/api/items/counts', ...Array.from({ length: 4 }, () => ({ body: COUNTS })));
        api.answer('GET', '/api/items', ...Array.from({ length: 4 }, () => ({ body: FIRST_PAGE })));
        api.answer('POST', '/api/subscriptions/delete', { body: { undo: null } });
        api.answer('POST', '/api/subscriptions', { status: 201, body: { subscription: NNG, foundOn: 'https://blog.nngroup.org/' } });
        open(null);

        await addFeed('nngroup.com');
        await waitFor(() => expect(screen.getByText(/20 articles/).textContent).not.toContain('found on'));

        await act(async () => fireEvent.click(button('Undo, remove NN/g latest articles')));
        await addFeed('nngroup.com');
        await waitFor(() => expect(screen.getByText(/20 articles/).textContent).toContain('found on blog.nngroup.org'));
    });

    test('a stale feed: the card marks it as the list does, its mark saying since when, said once', async () => {
        // In the article's own year: a date from another one is written with its year.
        setSystemTime(new Date('2026-12-28T12:00:00Z'));
        api.answer('POST', '/api/subscriptions', { status: 201, body: { subscription: { ...NNG, health: 'stale' }, foundOn: null } });
        api.answer('GET', '/api/items/counts', { body: COUNTS });
        api.answer('GET', '/api/items', { body: { ...FIRST_PAGE, items: [{ sortAt: '2026-06-10T18:00:00.000Z' }] } });
        open(null);

        await addFeed('nngroup.com');

        const line = await waitFor(() => found(screen.getByText(/20 articles/).closest('p') ?? undefined));
        const mark = found(line.querySelector('[data-health="stale"]') ?? undefined);

        expect(mark.textContent).toBe('Quiet since June');
        expect(line.textContent?.match(/quiet/gi)).toHaveLength(1);
        expect(screen.queryByText('Quiet lately')).toBeNull();
    });

    test('a healthy feed reads "latest", however old its newest article', async () => {
        api.answer('POST', '/api/subscriptions', { status: 201, body: { subscription: NNG, foundOn: null } });
        api.answer('GET', '/api/items/counts', { body: COUNTS });
        api.answer('GET', '/api/items', { body: { ...FIRST_PAGE, items: [{ sortAt: '2026-06-10T18:00:00.000Z' }] } });
        open(null);

        await addFeed('nngroup.com');

        expect(screen.queryByText('Quiet lately')).toBeNull();
        await waitFor(() => expect(screen.getByText(/20 articles/).textContent).toMatch(/latest/));
    });

    test('New category…: a feed already followed says the category was still created', async () => {
        const MUSIC = { id: 'music', slug: 'music', name: 'Music', color: 'leaf', position: 2, pinPosition: null, unread: 0 };

        api.answer('POST', '/api/categories', { status: 201, body: { category: MUSIC } });
        api.answer('POST', '/api/subscriptions', { status: 409, body: { error: { code: 'already_subscribed', message: '', retryable: false, subscriptionId: 's-css' } } });
        open(null);

        fireEvent.change(category(), { target: { value: 'new' } });
        fireEvent.change(screen.getByLabelText('Category name'), { target: { value: 'Music' } });
        await addFeedWithEnter('css-tricks.com');

        expect(said()).toBe('Created Music. You already follow this, filed under Design.');
        expect(within(screen.getByRole('dialog')).getByText(/^Created Music\./).textContent).toContain('You already follow this');
    });

    test('a description that only repeats the title is left out', async () => {
        const repeated = { ...NNG, title: 'Articles on Smashing', description: 'Recent content in Articles on Smashing' };

        api.answer('POST', '/api/subscriptions', { status: 201, body: { subscription: repeated, foundOn: null } });
        api.answer('GET', '/api/items/counts', { body: COUNTS });
        api.answer('GET', '/api/items', { body: FIRST_PAGE });
        open(null);

        await addFeed('smashingmagazine.com');

        expect(screen.queryByText(/Recent content in/)).toBeNull();
    });

    describe('a topic', () => {
        const CATALOGUE_FEEDS = ['Bon Appétit', 'Smitten Kitchen'].map((title) => ({ id: title, title, slug: title, categoryId: 'food-cooking', siteUrl: null, iconUrl: null, description: '', isFailing: false }));
        const type = (text: string) => act(async () => void fireEvent.change(address(), { target: { value: text } }));
        const asked = () => api.requests.filter((request) => request.path.startsWith('/api/guest')).map((request) => request.path);

        function answerCatalogue() {
            api.answer('GET', '/api/guest/feeds', { body: { feeds: CATALOGUE_FEEDS } });
            api.answer('GET', '/api/guest/items/counts', { body: { total: { items: 0, unread: 0 }, categories: [], feeds: [] } });
        }

        test('shows its feeds to follow; an address brings the form back; the feeds are asked for once', async () => {
            answerCatalogue();
            open('design');

            await type('bonappetit.com');
            expect(button('Add Feed')).toBeTruthy();
            expect(asked()).toEqual([]);

            await type('cooking');
            await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(2));
            expect(screen.queryByRole('button', { name: 'Add Feed' })).toBeNull();
            expect(screen.queryByLabelText('Category')).toBeNull();
            expect(document.activeElement).toBe(address());

            await type('nngroup.com');
            expect(category().value).toBe('design');
            expect(screen.queryByRole('list')).toBeNull();

            await type('kitchen');
            expect(screen.getAllByRole('listitem')).toHaveLength(1);
            expect(asked().sort()).toEqual(['/api/guest/feeds', '/api/guest/items/counts']);
        });

        test('Enter on it adds nothing, and Done closes', async () => {
            answerCatalogue();
            open(null);

            await addFeedWithEnter('cooking');

            expect(api.requests.filter((request) => request.method === 'POST')).toHaveLength(0);
            expect(address().getAttribute('aria-invalid')).toBeNull();
            expect(document.activeElement).toBe(address());

            await act(async () => fireEvent.click(button('Done')));
            expect(closed).toEqual([[]]);
        });

        // Four feeds are taller than a low window: Done must not be found only by scrolling past them.
        test('Done stays at the foot of the window on every screen', async () => {
            answerCatalogue();
            open(null);
            await type('cooking');

            expect(button('Done').parentElement!.className.split(' ')).toEqual(expect.arrayContaining(['sticky', 'bottom-0']));
        });

        test('See More on Discover closes the dialog', async () => {
            answerCatalogue();
            open(null);
            await type('cooking');

            const link = await screen.findByRole('link', { name: 'See More on Discover' });

            await act(async () => fireEvent.click(link));
            expect(closed).toEqual([[]]);
        });

        // Outside, the open dialog would make it inert: no Try Again, and nothing for a screen reader.
        test('a follow that fails says why inside the dialog, and on the page once the topic is gone', async () => {
            const refused = { status: 500, body: { error: { code: 'internal_error', message: '', retryable: true } } };

            answerCatalogue();
            api.answer('POST', '/api/subscriptions/catalogue', refused);
            render(
                <ShellToastHost>
                    <Dialog />
                    <ShellFeedback />
                </ShellToastHost>,
                { wrapper: ReaderScreen },
            );
            await type('kitchen');

            const follow = await screen.findByRole('button', { name: nameIgnoringSpaces('Follow Smitten Kitchen') });

            await act(async () => fireEvent.click(follow));

            const dialog = screen.getByRole('dialog');

            await waitFor(() => expect(within(dialog).getByRole('alert').textContent).toContain('Couldn’t Follow'));
            expect(within(dialog).getByRole('button', { name: 'Try Again' })).toBeTruthy();

            await type('nngroup.com');
            expect(within(dialog).queryByRole('alert')).toBeNull();
            expect(screen.getByRole('alert').textContent).toContain('Couldn’t Follow');
        });

        test('closing a failed follow’s message once its row has gone leaves the focus on the address', async () => {
            answerCatalogue();
            api.answer('POST', '/api/subscriptions/catalogue', { status: 500, body: { error: { code: 'internal_error', message: '', retryable: true } } });
            render(
                <ShellToastHost>
                    <Dialog />
                    <ShellFeedback />
                </ShellToastHost>,
                { wrapper: ReaderScreen },
            );
            await type('kitchen');
            await act(async () => fireEvent.click(await screen.findByRole('button', { name: nameIgnoringSpaces('Follow Smitten Kitchen') })));
            await type('appetit');

            const close = await within(screen.getByRole('dialog')).findByRole('button', { name: 'Close' });

            close.focus();
            await act(async () => fireEvent.click(close));
            await act(async () => new Promise<void>((resolve) => void requestAnimationFrame(() => resolve())));

            expect(document.activeElement === address()).toBe(true);
        });

        test('isn’t offered while the dialog replaces a broken feed', async () => {
            api.answer('POST', '/api/subscriptions', { status: 400, body: { error: { code: 'invalid_url', message: '', retryable: false } } });
            open('design', 'https://css-tricks.com', REPLACES);

            expect(screen.getByLabelText('Site or feed address')).toBeTruthy();
            await addFeedWithEnter('cooking');

            expect(within(screen.getByRole('dialog')).getByText('That doesn’t look like a web address.')).toBeTruthy();
            expect(asked()).toEqual([]);
        });
    });

    describe('replacing a broken feed', () => {
        test('without a broken feed to replace, there is no box', () => {
            open('design');
            expect(replaceBox()).toBeNull();
        });

        test('the box starts ticked; an added feed: the card says what it replaces from the start, and closing hands the replace back', async () => {
            answerAdded();
            open('design', 'https://css-tricks.com', REPLACES);

            expect(replaceBox()?.checked).toBe(true);

            await addFeed('https://css-tricks.com/feed/new');

            expect(screen.getByText(/^Replaces/).textContent).toBe('Replaces CSS-Tricks when you close this.');

            await act(async () => fireEvent.click(button('Done')));

            expect(replaced).toEqual([{ oldSubscriptionId: 's-css', newFeedId: 'f-nng', isReading: false }]);
        });

        test('Start reading: the replace still runs, and says the reader chose where to go', async () => {
            answerAdded();
            open('design', 'https://css-tricks.com', REPLACES);

            await addFeed('https://css-tricks.com/feed/new');
            await act(async () => fireEvent.click(button(/Start Reading/)));

            expect(replaced).toEqual([{ oldSubscriptionId: 's-css', newFeedId: 'f-nng', isReading: true }]);
        });

        test('unticked, nothing is replaced', async () => {
            answerAdded();
            open('design', 'https://css-tricks.com', REPLACES);

            fireEvent.click(found(replaceBox() ?? undefined));
            await addFeed('https://css-tricks.com/feed/new');

            expect(screen.queryByText(/^Replaces/)).toBeNull();

            await act(async () => fireEvent.click(button('Done')));

            expect(replaced).toEqual([undefined]);
        });

        test.each([
            ['a feed already followed', { status: 409, body: { error: { code: 'already_subscribed', message: '', retryable: false, subscriptionId: 's-css' } } }],
            ['a refusal', { status: 422, body: { error: { code: 'not_a_feed', message: '', retryable: false } } }],
        ])('%s replaces nothing, and the box stays', async (_, answer) => {
            api.answer('POST', '/api/subscriptions', answer);
            open('design', 'https://css-tricks.com', REPLACES);

            await addFeed('https://css-tricks.com');

            expect(replaceBox()?.checked).toBe(true);

            await act(async () => fireEvent.click(button(/Cancel/)));

            expect(replaced).toEqual([undefined]);
        });

        test('the card\'s Undo cancels the replace, and the box doesn\'t come back: one replace per dialog', async () => {
            answerAdded();
            api.answer('POST', '/api/subscriptions/delete', { body: { undo: null } });
            open('design', 'https://css-tricks.com', REPLACES);

            await addFeed('https://css-tricks.com/feed/new');
            await act(async () => fireEvent.click(button('Undo, remove NN/g latest articles')));

            expect(replaceBox()).toBeNull();

            await act(async () => fireEvent.click(button('Cancel')));

            expect(replaced).toEqual([undefined]);
        });

        test('after Add another feed the box is gone, and the first feed still replaces it', async () => {
            answerAdded();
            open('design', 'https://css-tricks.com', REPLACES);

            await addFeed('https://css-tricks.com/feed/new');
            await act(async () => fireEvent.click(button('Add Another Feed')));

            expect(replaceBox()).toBeNull();

            await act(async () => fireEvent.click(button('Cancel')));

            expect(replaced).toEqual([{ oldSubscriptionId: 's-css', newFeedId: 'f-nng', isReading: false }]);
        });
    });
});
