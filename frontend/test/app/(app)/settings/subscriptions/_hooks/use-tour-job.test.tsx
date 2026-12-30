// The Subscriptions tour on the reader's own feeds: doing its job, only looking at it, and what goes back however it ends.

import { bubble, bubbleTitle, hideTour, note, press, saved, settle, showTour } from '../../../../../helpers/tour';
import { navigations, path, search, trackNavigations } from '../../../../../helpers/navigation';
import { withDom } from '../../../../../helpers/dom';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Activity, type ReactNode } from 'react';
import { TourNote } from '../../../../../../src/app/(app)/_components/tour-note';
import { SubscriptionsManager } from '../../../../../../src/app/(app)/settings/subscriptions/_components/subscriptions-manager';
import { SUBSCRIPTIONS_PAGE } from '../../../../../../src/lib/routes';
import { stubApi, type ApiStub } from '../../../../../helpers/api';
import { resetMedia, setMedia } from '../../../../../helpers/media';
import { CATEGORY_LIST, PREFERENCES, ReaderScreen } from '../../../../../helpers/reader';

withDom();

const STEP_DONE_MS = 1400;

let api: ApiStub;

beforeEach(() => {
    showTour();
    trackNavigations();
    path.name = SUBSCRIPTIONS_PAGE;
    window.history.replaceState(null, '', SUBSCRIPTIONS_PAGE);
    api = stubApi();
    api.answer('PATCH', '/api/preferences', ...Array.from({ length: 3 }, () => ({ body: PREFERENCES })));
    api.answer('GET', '/api/categories', ...Array.from({ length: 3 }, () => ({ body: CATEGORY_LIST })));
});

afterEach(() => {
    hideTour();
    resetMedia();
    search.params = new URLSearchParams();
    api.restore();
});

function Page({ isShown = true, children }: { isShown?: boolean; children?: ReactNode }) {
    return (
        <ReaderScreen>
            <main>
                <Activity mode={isShown ? 'visible' : 'hidden'}>
                    <TourNote page="subscriptions" />
                    <SubscriptionsManager />
                </Activity>
                {children}
            </main>
        </ReaderScreen>
    );
}

async function openSubscriptions() {
    const { rerender } = render(<Page />);

    await settle();

    return {
        // To another page, which leaves this one hidden, as Next does.
        leave: async () => {
            path.name = '/all';
            window.history.replaceState(null, '', '/all');
            rerender(<Page isShown={false}><h1 tabIndex={-1}>Front Page</h1></Page>);
            await settle();
        },
        comeBack: async () => {
            path.name = SUBSCRIPTIONS_PAGE;
            window.history.replaceState(null, '', SUBSCRIPTIONS_PAGE);
            rerender(<Page />);
            await settle();
        },
    };
}

const box = (name: string) => screen.getByRole<HTMLInputElement>('checkbox', { name: `Select ${name}` });
const ticked = () => screen.queryAllByRole<HTMLInputElement>('checkbox', { name: /^Select (CSS|UX|Misc)/ }).filter((input) => input.checked).map((input) => input.getAttribute('aria-label') ?? '');
const isSelecting = () => document.querySelector('[data-selecting]')?.getAttribute('data-selecting') === 'true';
const text = () => bubble()?.textContent ?? '';
const later = (ms: number) => act(() => Bun.sleep(ms));

async function pressOnPage(name: string) {
    await act(async () => {
        screen.getAllByRole('button', { name }).at(0)!.click();
        await Bun.sleep(5);
    });
}

async function tick(name: string) {
    await act(async () => {
        box(name).click();
        await Bun.sleep(5);
    });
}

const moveMenu = () => screen.getByRole('menu', { name: /^Move \d feeds? to/, hidden: true });

async function moveTo(category: string) {
    const trigger = screen.getByRole('button', { name: /^Move To/ });

    act(() => {
        trigger.focus();
        moveMenu().showPopover();
    });
    // As it closes, a browser gives the focus back to its button first.
    moveMenu().addEventListener('toggle', () => trigger.focus(), { capture: true, once: true });
    await act(async () => {
        within(moveMenu()).getByRole('menuitem', { name: category, hidden: true }).click();
        await Bun.sleep(5);
    });
}

describe('only looking', () => {
    test('Next to the end shows each control, leaves nothing ticked or moved, and says so', async () => {
        await openSubscriptions();
        await press('Show Me How');
        expect(text()).toContain('Change Several at Once');
        expect(text()).toContain('Press Select.');
        expect(text()).toContain('1 of 3');

        await press('Next');
        expect(isSelecting()).toBe(true);
        expect(ticked()).toEqual([]);
        expect(text()).toContain('Pick a Few Feeds');
        expect(text()).toContain('2 of 3');

        await press('Next');
        expect(ticked()).toHaveLength(2);
        expect(text()).toContain('Choose What Happens');
        expect(text()).toContain('3 of 3');

        await press('Finish');
        expect(isSelecting()).toBe(false);
        expect(ticked()).toEqual([]);
        expect(text()).toContain('That’s the Whole Tour!');
        expect(text()).toContain('Your feeds are just as you left them.');
        expect(saved(api)).toEqual(['tour-subscriptions']);
        expect(api.requests.filter(({ method }) => method === 'PUT')).toEqual([]);
    });

    test('the last button says Finish, and End Tour isn’t beside it', async () => {
        await openSubscriptions();
        await press('Show Me How');
        expect(screen.getByRole('button', { name: 'End Tour' })).toBeDefined();

        await press('Next');
        await press('Next');
        expect(within(bubble()!).getAllByRole('button').map((button) => button.textContent)).toEqual(['Finish']);
    });

    test('says Tap on a touch screen', async () => {
        setMedia('(pointer: coarse)', true);
        await openSubscriptions();
        await press('Show Me How');

        expect(text()).toContain('Tap Select.');
    });
});

describe('doing it', () => {
    async function atTheBar() {
        await openSubscriptions();
        await press('Show Me How');
        await pressOnPage('Select');
        expect(bubbleTitle()).toBe('Pick a Few Feeds');

        await tick('CSS-Tricks');
        expect(bubbleTitle()).toBe('That’s It!');

        await tick('UX Collective');
        await later(STEP_DONE_MS + 50);
        expect(bubbleTitle()).toBe('Choose What Happens');
        expect(ticked()).toHaveLength(2);
    }

    test('feeds really move, and the goodbye says they are where the reader put them', async () => {
        api.answer('PUT', '/api/subscriptions/category', { status: 204 });
        await atTheBar();
        await moveTo('Film');

        expect(text()).toContain('Your feeds are where you put them.');
        expect(api.requests.find(({ method }) => method === 'PUT')?.body).toEqual({ ids: ['s-css', 's-ux'], categoryId: 'film' });
        expect(ticked()).toEqual([]);
        expect(isSelecting()).toBe(false);
        expect(saved(api)).toEqual(['tour-subscriptions']);

        // Past the frames in which a row would take the focus.
        await later(50);
        expect(document.activeElement === bubble()).toBe(true);
    });

    test('moving right after a tick, with That’s It! still up, finishes it too', async () => {
        api.answer('PUT', '/api/subscriptions/category', { status: 204 });
        await openSubscriptions();
        await press('Show Me How');
        await pressOnPage('Select');
        await tick('CSS-Tricks');
        await moveTo('Film');

        expect(text()).toContain('Your feeds are where you put them.');
    });

    test('a move the server refuses isn’t one: the goodbye takes its words back', async () => {
        api.answer('PUT', '/api/subscriptions/category', { status: 500, body: { error: { code: 'internal', message: '', retryable: true } }, held: true });
        await atTheBar();
        await moveTo('Film');
        expect(text()).toContain('Your feeds are where you put them.');

        await act(async () => {
            api.release();
            await Bun.sleep(5);
        });
        expect(text()).toContain('Your feeds are just as you left them.');
    });

    test('opening Move To and closing it again isn’t doing it', async () => {
        await atTheBar();

        act(() => moveMenu().showPopover());
        await settle();
        act(() => moveMenu().hidePopover());
        await later(STEP_DONE_MS + 50);

        expect(bubbleTitle()).toBe('Choose What Happens');
    });

    test('each tick starts the wait again, and unticking takes That’s It! back', async () => {
        await openSubscriptions();
        await press('Show Me How');
        await pressOnPage('Select');
        await tick('CSS-Tricks');
        await later(STEP_DONE_MS - 400);
        await tick('UX Collective');
        // Past the first tick's wait, well before the second's.
        await later(600);
        expect(bubbleTitle()).toBe('That’s It!');

        await tick('CSS-Tricks');
        await tick('UX Collective');
        expect(bubbleTitle()).toBe('Pick a Few Feeds');
        await later(STEP_DONE_MS + 50);
        expect(bubbleTitle()).toBe('Pick a Few Feeds');
    });
});

describe('the two feeds Next ticks', () => {
    async function atTheBarByNext() {
        await openSubscriptions();
        await press('Show Me How');
        await press('Next');
        await press('Next');
        expect(ticked()).toEqual(['Select CSS-Tricks', 'Select UX Collective']);
    }

    test('make room for the reader’s own first tick, so only that one moves', async () => {
        api.answer('PUT', '/api/subscriptions/category', { status: 204 });
        await atTheBarByNext();
        await tick('Misc');
        expect(ticked()).toEqual(['Select Misc']);

        await moveTo('Film');
        expect(api.requests.find(({ method }) => method === 'PUT')?.body).toEqual({ ids: ['s-misc'], categoryId: 'film' });
    });

    test('make room once: the ticks after it add up as always', async () => {
        await atTheBarByNext();
        await tick('Misc');
        await tick('CSS-Tricks');

        expect(ticked()).toEqual(['Select CSS-Tricks', 'Select Misc']);
    });

    test('both go when the reader unticks one of them', async () => {
        await atTheBarByNext();
        await tick('CSS-Tricks');

        expect(ticked()).toEqual([]);
    });

    test('are the reader’s too with the box that ticks every feed', async () => {
        await atTheBarByNext();
        await act(async () => {
            screen.getByRole('checkbox', { name: /Select every feed shown$/ }).click();
            await Bun.sleep(5);
        });

        expect(ticked()).toHaveLength(3);
    });

    test('are what the bar is about for a reader who uses it as it is', async () => {
        api.answer('PUT', '/api/subscriptions/category', { status: 204 });
        await atTheBarByNext();
        await moveTo('Film');

        expect(api.requests.find(({ method }) => method === 'PUT')?.body).toEqual({ ids: ['s-css', 's-ux'], categoryId: 'film' });
    });
});

test('a search that matches no feed goes as the tour begins, so its steps have something to point at', async () => {
    await openSubscriptions();

    const field = screen.getByRole<HTMLInputElement>('searchbox');

    fireEvent.change(field, { target: { value: 'no such feed' } });
    await settle();
    expect(screen.queryAllByRole('checkbox', { name: /^Select (CSS|UX|Misc)/ })).toEqual([]);

    await press('Show Me How');
    await press('Next');
    await press('Next');

    expect(field.value).toBe('');
    expect(ticked()).toHaveLength(2);
});

describe('ending it early', () => {
    async function withOneTicked() {
        const page = await openSubscriptions();

        await press('Show Me How');
        await press('Next');
        await tick('CSS-Tricks');

        return page;
    }

    test.each([
        ['End Tour', () => press('End Tour')],
        ['Escape', () => act(async () => void fireEvent.keyDown(document.body, { key: 'Escape' }))],
        ['Done, on the page', () => pressOnPage('Done')],
    ])('%s takes the tick away, turns Select off and marks it seen', async (_how, end) => {
        await withOneTicked();
        await end();
        await settle();

        expect(bubble()).toBeNull();
        expect(isSelecting()).toBe(false);
        expect(ticked()).toEqual([]);
        expect(saved(api)).toEqual(['tour-subscriptions']);
    });

    test('leaving the page does as well, and the rest is offered from the first step', async () => {
        const page = await withOneTicked();

        await page.leave();
        expect(bubble()).toBeNull();

        await page.comeBack();
        expect(isSelecting()).toBe(false);
        expect(ticked()).toEqual([]);
        expect(note()?.textContent).toContain('Finish the tour? 3 steps left.');
        expect(saved(api)).toEqual([]);
    });

    test.each([
        ['End Tour', () => press('End Tour')],
        ['Escape', () => act(async () => void fireEvent.keyDown(document.body, { key: 'Escape' }))],
    ])('%s leaves what was ticked before the tour, and Select on', async (_how, end) => {
        await openSubscriptions();
        await pressOnPage('Select');
        await tick('UX Collective');
        await press('Show Me How');
        // Already pressed, so the tour goes on from there.
        expect(bubbleTitle()).toBe('Pick a Few Feeds');

        await tick('CSS-Tricks');
        await end();
        await settle();

        expect(ticked()).toEqual(['Select UX Collective']);
        expect(isSelecting()).toBe(true);
    });
});

test('Finish leaves what was ticked before the tour as well, and Select on', async () => {
    await openSubscriptions();
    await pressOnPage('Select');
    await tick('UX Collective');
    await press('Show Me How');
    await press('Next');
    expect(bubbleTitle()).toBe('Choose What Happens');

    await press('Finish');
    await settle();

    expect(ticked()).toEqual(['Select UX Collective']);
    expect(isSelecting()).toBe(true);
});

test('Done turns Select off also when it was on before the tour', async () => {
    await openSubscriptions();
    await pressOnPage('Select');
    await press('Show Me How');
    await pressOnPage('Done');
    await settle();

    expect(bubble()).toBeNull();
    expect(isSelecting()).toBe(false);
});

test('without the tour, Escape leaves select mode as always', async () => {
    await openSubscriptions();
    await pressOnPage('Select');
    await tick('CSS-Tricks');
    await act(async () => void fireEvent.keyDown(document.body, { key: 'Escape' }));

    expect(isSelecting()).toBe(false);
    expect(ticked()).toEqual([]);
});

test('from the list of categories the tour goes to the feeds, which it is about', async () => {
    search.params = new URLSearchParams({ view: 'categories' });
    await openSubscriptions();
    await press('Show Me How');

    expect(navigations).toEqual([SUBSCRIPTIONS_PAGE]);
});
