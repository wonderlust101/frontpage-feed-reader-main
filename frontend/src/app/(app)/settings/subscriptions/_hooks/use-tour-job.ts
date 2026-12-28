// The tour's one real job, on the reader's own feeds: each step finds its control here, doing it takes the tour on, and
// however the tour ends, what was ticked and turned on for it goes back.

import type { Subscription } from '@frontpage/shared';
import { useEffect, useEffectEvent, useRef } from 'react';
import { TOUR_STEPS } from '@/features/hints/tour-steps';
import { useTour } from '../../../_hooks/use-tour';
import { useTourState, useTourStore, type TourStoreState } from '../../../_lib/tour-store';
import { useSettingsStore, type SettingsState } from '../_lib/settings-store';

interface TourJob {
    // Null until both lists are there.
    feeds: readonly Subscription[] | null;
    // The feeds' rows on the page; null while it lists categories.
    feedKeys: string[] | null;
    setSelecting: (isSelecting: boolean) => void;
    // From the list of categories back to the feeds.
    showFeeds: () => void;
}

// As the page was when the tour began.
interface Before extends Pick<SettingsState, 'selected' | 'isSelecting'> { places: string | null }

// The steps, by their place in TOUR_STEPS.
const SELECT = 0;
const PICK = 1;
const CHOOSE = 2;

const CONTROLS = TOUR_STEPS.subscriptions.map((step) => step.target);

// What Next ticks for a reader who would rather look, as the bar shows only with something ticked.
const TICKED_BY_NEXT = 2;

export function useTourJob({ feeds, feedKeys, setSelecting, showFeeds }: TourJob) {
    const settings = useSettingsStore();
    const tourStore = useTourStore();
    const { next, send, setDone } = useTour();
    const step = useTourState(stepOf);
    const isOn = step !== null && feeds !== null;
    // Its goodbye says where the feeds are, and the server may still refuse the move.
    const isOver = useTourState(({ tour }) => tour.kind === 'goodbye') && feeds !== null;
    const places = isOn || isOver ? placesOf(feeds) : null;
    const before = useRef<Before>(null);

    const begin = useEffectEvent(() => {
        const { selected, isSelecting, actions } = settings.getState();

        before.current = { selected, isSelecting, places };
        // One that matches no feed would leave the steps nothing to point at.
        actions.setSearch('');
    });

    const putBack = useEffectEvent(() => {
        const { selected, actions } = settings.getState();
        const kept = [...selected].filter((key) => before.current?.selected.has(key));

        if (!before.current?.isSelecting && tourStore.getState().tour.kind !== 'goodbye') {
            setSelecting(false);
        } else {
            // Without a word on the focus: it is still where it was, or the bubble that says goodbye takes it.
            actions.clearSelection();

            if (!before.current?.isSelecting)
                actions.setSelecting(false);
        }

        actions.selectAll(kept);
    });

    // Select and the ticks, whoever changes them.
    const heard = useEffectEvent((now: SettingsState, was: SettingsState) => {
        const at = stepOf(tourStore.getState());

        if (now.isSelecting && !was.isSelecting && at === SELECT) {
            next(CONTROLS);
        } else if (!now.isSelecting && was.isSelecting && at !== null) {
            // Done: the reader has seen enough.
            send({ type: 'end' });
        } else if (now.selected !== was.selected && at === PICK) {
            const isTicked = [...now.selected].some((key) => !before.current?.selected.has(key));

            setDone(isTicked ? [...CONTROLS] : null);
        }
    });

    // Next does the step for whoever would rather not, so the one after it has something to point at.
    const prepare = useEffectEvent(() => {
        const { isSelecting, selected, actions } = settings.getState();

        if (!feedKeys)
            showFeeds();

        if (step !== SELECT) {
            actions.setSelecting(true);
        } else if (isSelecting) {
            next(CONTROLS);
        }

        if (step === CHOOSE && selected.size === 0)
            actions.tickForTour(feedKeys?.slice(0, TICKED_BY_NEXT) ?? []);
    });

    const compare = useEffectEvent(() => {
        const hasMoved = before.current !== null && places !== before.current.places;

        tourStore.setState({ hasMoved });

        if (!hasMoved)
            return;

        // Moved while the ticks' That's It! was still up: that step is done too.
        if (step === PICK && tourStore.getState().done)
            next(CONTROLS);

        if (stepOf(tourStore.getState()) === CHOOSE)
            next(CONTROLS);
    });

    // Its end also runs as the page is left, which Next then keeps, hidden.
    useEffect(() => {
        if (!isOn)
            return;

        begin();

        const stop = settings.subscribe((now, was) => heard(now, was));

        return () => {
            stop();
            putBack();
        };
    }, [isOn, settings]);

    useEffect(() => {
        if (isOn)
            prepare();
    }, [isOn, step]);

    useEffect(() => {
        if (isOn || isOver)
            compare();
    }, [isOn, isOver, places]);
}

function stepOf({ tour }: TourStoreState): number | null {
    return tour.kind === 'running' && tour.page === 'subscriptions' ? tour.step : null;
}

// Where every feed is, and how it shows there: a move taken back leaves it as it was.
function placesOf(feeds: readonly Subscription[]): string {
    return feeds.map(({ id, categoryId, layout, pinPosition }) => `${id} ${categoryId} ${layout} ${pinPosition !== null}`).sort().join();
}
