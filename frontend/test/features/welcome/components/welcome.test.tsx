// The welcome as a reader uses it: picking moods, the messages, Skip, and what it does when the feeds didn't load.

import { withDom } from '../../../helpers/dom';
import { fullLoads, trackNavigations } from '../../../helpers/navigation';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, mock, test } from 'bun:test';
import { Welcome, type WelcomeFailure } from '../../../../src/features/welcome/components/welcome';
import { NO_PICKS, type Picks } from '../../../../src/features/welcome/picks';
import { smallDiscover, story } from '../../../helpers/small-discover';

type WelcomeProps = Parameters<typeof Welcome>[0];

withDom();

beforeEach(trackNavigations);

const TODAY = smallDiscover({ changes: { 'Science 1': { newest: [story('rocket', 9)] }, 'Programming 1': { newest: [story('code', 8)] } } });
const NEED = 'Pick at least one, or skip for now.';
const FAILURE: WelcomeFailure = { title: 'Couldn’t Save That', reason: 'You’re offline. Reconnect, then try again.' };

function open(props: Partial<WelcomeProps> = {}) {
    return render(<Welcome readerName="Sam" discover={TODAY} startingPicks={NO_PICKS} onPicksChange={() => {}} onFollow={async () => null} onSkip={async () => null} {...props} />);
}

const mood = (name: string) => screen.getByRole<HTMLInputElement>('checkbox', { name: new RegExp(name) });

const button = (name: string | RegExp) => screen.getByRole('button', { name });

describe('picking moods', () => {
    test('greets the reader by name, and starts with the picks it is given', () => {
        open({ startingPicks: { ...NO_PICKS, moods: ['teach-me'] } });

        expect(screen.getByRole('heading', { name: 'Welcome, Sam!' })).toBeTruthy();
        expect(mood('Teach Me Something').checked).toBe(true);
        expect(mood('Feed Me').checked).toBe(false);
    });

    test('the first pick takes the place of the empty spot, and every pick is passed on', () => {
        const onPicksChange = mock<(picks: Picks) => void>(() => {});

        open({ onPicksChange });
        expect(screen.getByText('Your first story lands here.')).toBeTruthy();

        fireEvent.click(mood('Teach Me Something'));

        expect(screen.queryByText('Your first story lands here.')).toBeNull();
        // Once in the small front page, once in the line above the button; CSS shows one of them.
        expect(screen.getAllByText('Story rocket')).toHaveLength(2);
        expect(onPicksChange.mock.calls.map(([picks]) => picks.moods)).toEqual([['teach-me']]);
        expect(screen.getByRole('status').textContent).toBe('6 feeds on your front page');

        fireEvent.click(mood('Teach Me Something'));

        expect(screen.getByText('Your first story lands here.')).toBeTruthy();
        expect(onPicksChange.mock.lastCall![0].moods).toEqual([]);
    });

    test('the line shows the last pick, also when another story leads', () => {
        open();
        fireEvent.click(mood('Teach Me Something'));
        fireEvent.click(mood('Get Nerdy'));

        expect(screen.getByText('On your front page').parentElement!.textContent).toContain('Story code');
        expect(screen.getByText('From 15 feeds')).toBeTruthy();
    });

    test('See My Feeds with nothing picked says so, keeps every button, and the next pick takes it away', () => {
        open();

        const before = screen.getAllByRole('button');

        fireEvent.click(button('See My Feeds'));

        expect(screen.getByRole('alert').textContent).toBe(NEED);
        expect(screen.getAllByRole('button').every((other, index) => other === before[index])).toBe(true);
        expect(screen.getByRole('heading', { name: 'Welcome, Sam!' })).toBeTruthy();

        fireEvent.click(mood('Feed Me'));

        expect(screen.queryByText(NEED)).toBeNull();
    });
});

describe('Skip for Now', () => {
    test('is sent once, however often it is pressed', () => {
        const onSkip = mock(() => new Promise<null>(() => {}));

        open({ onSkip });
        fireEvent.click(button('Skip for Now'));
        fireEvent.click(button('Skip for Now'));

        expect(onSkip).toHaveBeenCalledTimes(1);
        expect(button('Skip for Now').getAttribute('aria-busy')).toBe('true');
    });

    test('a failure says why; Try Again sends it again, and closing it goes back to the button', async () => {
        const onSkip = mock(async () => FAILURE as WelcomeFailure | null);

        open({ onSkip });
        await act(async () => void fireEvent.click(button('Skip for Now')));

        expect(screen.getByRole('alert').textContent).toContain('Couldn’t Save That');
        expect(screen.getByRole('alert').textContent).toContain('You’re offline.');

        await act(async () => void fireEvent.click(button('Try Again')));

        expect(onSkip).toHaveBeenCalledTimes(2);

        fireEvent.click(button('Close'));

        expect(screen.queryByText('Couldn’t Save That')).toBeNull();
        expect(document.activeElement).toBe(button('Skip for Now'));
    });
});

describe('when the feeds could not be loaded', () => {
    test('the usual card shows, Try Again loads the page again, and Skip still works', async () => {
        const onSkip = mock(async () => null);

        open({ discover: null, onSkip });

        expect(screen.getByRole('heading', { name: /Your Moods Didn.t Show Up/ })).toBeTruthy();
        // Where the focus lands when a page opens.
        expect(screen.getByRole('heading', { level: 1 }).getAttribute('tabindex')).toBe('-1');
        expect(screen.queryAllByRole('checkbox')).toEqual([]);
        expect(screen.queryByRole('button', { name: 'See My Feeds' })).toBeNull();

        fireEvent.click(button('Try Again'));
        expect(fullLoads).toHaveLength(1);

        await act(async () => void fireEvent.click(button('Skip for Now')));
        expect(onSkip).toHaveBeenCalledTimes(1);
    });
});
