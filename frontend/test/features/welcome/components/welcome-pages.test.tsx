// Turning between the welcome's two pages: the address, the focus, the presses it ignores, and Follow.

import { withDom } from '../../../helpers/dom';
import { followAddress, trackNavigations } from '../../../helpers/navigation';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, mock, spyOn, test } from 'bun:test';
import { Welcome, type WelcomeFailure } from '../../../../src/features/welcome/components/welcome';
import { NO_PICKS, type Picks } from '../../../../src/features/welcome/picks';
import { smallDiscover, story } from '../../../helpers/small-discover';

type WelcomeProps = Parameters<typeof Welcome>[0];

withDom();

const TODAY = smallDiscover({ changes: { 'Science 1': { newest: [story('rocket', 9)] } } });
const TWO_MOODS: Picks = { ...NO_PICKS, moods: ['feed-me', 'teach-me'] };
const NEED = 'Pick at least one, or skip for now.';
const FAILURE: WelcomeFailure = { title: 'Couldn’t Follow Those Feeds', reason: 'You’re offline. Reconnect, then try again.' };

let now = 1000;
let clock: ReturnType<typeof spyOn<Performance, 'now'>>;
let endAddress: () => void;

beforeEach(() => {
    trackNavigations();
    history.replaceState(null, '', '/welcome');
    endAddress = followAddress();
    clock = spyOn(performance, 'now').mockImplementation(() => now);
});

afterEach(() => {
    endAddress();
    clock.mockRestore();
});

function open(props: Partial<WelcomeProps> = {}) {
    return render(<Welcome readerName="Sam" discover={TODAY} startingPicks={TWO_MOODS} onPicksChange={() => {}} onFollow={async () => null} onSkip={async () => null} {...props} />);
}

const button = (name: string | RegExp) => screen.getByRole('button', { name });

const press = (name: string | RegExp) => act(async () => void fireEvent.click(button(name)));

const later = (ms: number) => void (now += ms);

const heading = () => screen.getByRole('heading', { level: 1 });

const mood = (name: string) => screen.getByRole<HTMLInputElement>('checkbox', { name: new RegExp(name) });

const feed = (name: string) => screen.getAllByRole<HTMLInputElement>('checkbox').find((input) => input.closest('label')!.textContent!.endsWith(name))!;

async function turnTo(page: 'feeds' | 'moods') {
    await press(page === 'feeds' ? 'See My Feeds' : 'Back');
    await waitFor(() => expect(heading().textContent).toBe(page === 'feeds' ? 'Meet Your Feeds' : 'Welcome, Sam!'));
    later(1000);
}

describe('turning the page', () => {
    test('See My Feeds shows page 2 in the address, with the focus on its title', async () => {
        open();
        await turnTo('feeds');

        expect(location.search).toBe('?page=feeds');
        expect(document.activeElement === heading()).toBe(true);
        expect(screen.getByText('2 of 2')).toBeTruthy();
        expect(screen.getAllByRole('tab')).toHaveLength(2);
    });

    test('Back is the first button, Follow the second', async () => {
        open();
        await turnTo('feeds');

        const names = screen.getAllByRole('button').map((each) => each.textContent);

        expect(names.slice(-2)).toEqual(['Back', 'Follow 12 Feeds']);
    });

    test('Back and the browser’s own Back both return to page 1 with every pick and change', async () => {
        open();
        await turnTo('feeds');
        fireEvent.click(feed('Science 2'));
        await turnTo('moods');

        expect(location.search).toBe('');
        expect(document.activeElement === heading()).toBe(true);
        expect([mood('Feed Me').checked, mood('Teach Me').checked, mood('Catch Me Up').checked]).toEqual([true, true, false]);

        await turnTo('feeds');
        expect(feed('Science 2').checked).toBe(false);
        expect(button('Follow 11 Feeds')).toBeTruthy();

        act(() => history.back());
        await waitFor(() => expect(heading().textContent).toBe('Welcome, Sam!'));

        expect(location.search).toBe('');
        expect(mood('Teach Me').checked).toBe(true);
    });

    test('Back goes back in the history, so the browser’s Forward leads to page 2 again', async () => {
        open();
        await turnTo('feeds');
        await turnTo('moods');
        act(() => history.forward());

        await waitFor(() => expect(heading().textContent).toBe('Meet Your Feeds'));
    });

    test('a page opened at page 2 starts there without taking the focus, and Back still leads to page 1', async () => {
        history.replaceState(null, '', '/welcome?page=feeds');
        open();

        expect(heading().textContent).toBe('Meet Your Feeds');
        expect(document.activeElement === document.body).toBe(true);

        await turnTo('moods');
        expect(location.search).toBe('');
    });

    test('page 2 with nothing picked is page 1, in the address too', () => {
        history.replaceState(null, '', '/welcome?page=feeds');
        open({ startingPicks: NO_PICKS });

        expect(heading().textContent).toBe('Welcome, Sam!');
        expect(location.search).toBe('');
    });

    test('a double press on See My Feeds turns one page, and for 300 ms no button does anything', async () => {
        const onFollow = mock(async () => null);

        open({ onFollow });

        const entries = history.length;

        await act(async () => {
            fireEvent.click(button('See My Feeds'));
            fireEvent.click(screen.getAllByRole('button').at(-1)!);
        });

        expect(history.length).toBe(entries + 1);
        expect(heading().textContent).toBe('Meet Your Feeds');

        later(299);
        await press(/^Follow/);
        await press('Back');
        expect(onFollow).not.toHaveBeenCalled();
        expect(heading().textContent).toBe('Meet Your Feeds');

        later(1);
        await press(/^Follow/);
        expect(onFollow).toHaveBeenCalledTimes(1);
    });
});

describe('Follow', () => {
    test('sends every ticked feed of every picked mood once, open or not, also on a double press', async () => {
        const onFollow = mock<(ids: string[]) => Promise<null>>(() => new Promise(() => {}));

        open({ onFollow });
        await turnTo('feeds');
        fireEvent.click(button(/^Follow/));
        fireEvent.click(button(/^Follow/));

        expect(onFollow).toHaveBeenCalledTimes(1);
        expect(onFollow.mock.calls[0]![0]).toHaveLength(12);
        expect(onFollow.mock.calls[0]![0]).toContain('id-of-science-1');
        expect(button('Following…').getAttribute('aria-busy')).toBe('true');
    });

    test('one feed is one feed', async () => {
        open({ startingPicks: { ...NO_PICKS, moods: ['teach-me'], off: ['culture'], out: ['science-1', 'science-2'] } });
        await turnTo('feeds');

        expect(button('Follow 1 Feed')).toBeTruthy();
    });

    test('with every feed off it says so and sends nothing', async () => {
        const onFollow = mock(async () => null);

        open({ onFollow, startingPicks: { ...TWO_MOODS, off: ['food-cooking', 'health-wellness', 'science', 'culture'] } });
        await turnTo('feeds');

        const before = screen.getAllByRole('button');

        await press('Follow Feeds');

        expect(screen.getByRole('alert').textContent).toBe(NEED);
        expect(screen.getAllByRole('button').every((other, index) => other === before[index])).toBe(true);
        expect(onFollow).not.toHaveBeenCalled();
    });

    test('a failure keeps the picks, and Try Again sends them again; closing it goes back to Follow', async () => {
        const onFollow = mock<(ids: string[]) => Promise<WelcomeFailure>>(async () => FAILURE);

        open({ onFollow });
        await turnTo('feeds');
        fireEvent.click(feed('Science 2'));
        await press('Follow 11 Feeds');

        expect(screen.getByRole('alert').textContent).toContain('Couldn’t Follow Those Feeds');
        expect(feed('Science 2').checked).toBe(false);

        // What is ticked by then, not what was.
        fireEvent.click(feed('Science 3'));
        await press('Try Again');
        expect(onFollow.mock.calls.map(([ids]) => ids.length)).toEqual([11, 10]);

        fireEvent.click(button('Close'));
        expect(screen.queryByRole('alert')).toBeNull();
        expect(document.activeElement === button('Follow 10 Feeds')).toBe(true);
    });
});

describe('while it is leaving', () => {
    test('ticking and Back do nothing', async () => {
        const onPicksChange = mock(() => {});

        open({ onPicksChange, onFollow: () => new Promise(() => {}) });
        await turnTo('feeds');
        await press(/^Follow/);
        fireEvent.click(feed('Science 2'));
        await press('Back');

        expect(feed('Science 2').checked).toBe(true);
        expect(onPicksChange).not.toHaveBeenCalled();
        expect(heading().textContent).toBe('Meet Your Feeds');
    });

    test('a failure that comes after the browser’s Back shows nothing, as its button is gone', async () => {
        let fail: (failure: WelcomeFailure) => void = () => {};

        open({ onFollow: () => new Promise((resolve) => (fail = resolve)) });
        await turnTo('feeds');
        await press(/^Follow/);
        act(() => history.back());
        await waitFor(() => expect(heading().textContent).toBe('Welcome, Sam!'));
        await act(async () => fail(FAILURE));

        expect(screen.queryByRole('alert')).toBeNull();
    });
});

describe('the messages', () => {
    test('belong to their page, and go with it', async () => {
        open({ onFollow: async () => FAILURE });
        await turnTo('feeds');
        await press(/^Follow/);
        expect(screen.getByRole('alert').textContent).toContain('Couldn’t Follow');

        await turnTo('moods');
        expect(screen.queryByRole('alert')).toBeNull();
    });
});

describe('what is read out', () => {
    test('a pick says how many feeds, and opening a mood says it is open', async () => {
        open();
        await turnTo('feeds');
        fireEvent.click(feed('Food & Cooking 4'));
        expect(screen.getByRole('status').textContent).toBe('13 feeds on your front page');

        fireEvent.click(screen.getByRole('tab', { name: /Teach Me/ }));
        expect(screen.getByRole('status').textContent).toBe('Teach Me Something, open');
    });
});
