'use client';

// The tour beside the page's controls: a bubble for each step, and between two pages the question whether to go on. One for
// the whole shell, outside the sidebar, whose closing would close the bubble too.

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useEffectEvent, useRef } from 'react';
import { Icon, type IconName } from '@/components/ui/icon';
import { HintBubble, HintButton, HintLink } from '@/features/hints/components/hint-bubble';
import { useControlLayer } from '@/features/hints/hooks/use-control-layer';
import { useControls } from '@/features/hints/hooks/use-controls';
import { useIsTyping } from '@/features/hints/hooks/use-is-typing';
import type { Box } from '@/features/hints/place-bubble';
import { currentStep } from '@/features/hints/tour-state';
import { END_TOUR, goodbyeMessage, pagesSeenLabel, QUESTIONS, STEP_DONE, stoppedMessage, type NextStop, type TourStop } from '@/features/hints/tour-steps';
import { useMediaQuery } from '@/lib/hooks/use-media-query';
import { DISCOVER_PAGE, READER_HOME, SUBSCRIPTIONS_PAGE } from '@/lib/routes';
import { useTour } from '../_hooks/use-tour';
import { focusPageHeading } from '../_lib/focus-page-heading';
import { firstStory, tourPageAt } from '../_lib/tour-pages';

// How long the bubble says That's It! before the next step, and No Problem! before it leaves.
const STEP_DONE_MS = 1400;
const STOPPED_MS = 6000;

const PAGE_STICKERS: Record<TourStop, IconName> = { 'front-page': 'all-items', article: 'reading', discover: 'website', subscriptions: 'feed' };

// `isFollowing`: a Follow was pressed, and the server hasn't answered yet.
export function TourGuide({ isFollowing }: { isFollowing: boolean }) {
    const pathname = usePathname();
    const router = useRouter();
    const pointer = useMediaQuery('(pointer: coarse)', false) ? 'touch' : 'mouse';
    const isTyping = useIsTyping();
    const { tour, done, story, hasMoved, setDone, send, next, pages } = useTour();
    const page = tourPageAt(pathname);
    const controls = useControls(pathname, page);
    const isHere = tour.kind === 'running' && tour.page === page;
    // A step just done stands as it was, also when doing it took its control away.
    const here = done ?? controls;
    const current = isHere && here ? currentStep(tour.page, tour.step, here) : null;
    const isPageEmpty = isHere && controls !== null && current === null;
    const isGoingOn = done !== null && !isTyping;
    const shownStep = done ? undefined : current?.index;
    const beforePress = useRef<readonly string[]>([]);

    // Not on Subscriptions: a look into Move To moves nothing. That page knows when a step of its own is done.
    useControlLayer(tour.kind === 'running' && tour.page !== 'subscriptions' ? (current?.step.target ?? null) : null, (isOpen) => {
        if (isOpen)
            beforePress.current = here ?? [];

        setDone(isOpen ? null : beforePress.current);
    });

    // Opening a story is the first step; one with a site of its own opens there, in a new tab, and this page stays.
    const heardClick = useEffectEvent((event: MouseEvent) => {
        const isSiteStory = event.target instanceof Element && event.target.closest('.article-row h3 a[target="_blank"]') !== null;

        if (isSiteStory && here && current?.step.target === 'story-dot')
            next(here);
    });

    useEffect(() => {
        const listener = (event: MouseEvent) => heardClick(event);

        // Before the row marks it read, which takes the dot away.
        document.addEventListener('click', listener, true);

        return () => document.removeEventListener('click', listener, true);
    }, []);

    const goOn = useEffectEvent(() => next(done ?? []));
    const keepStep = useEffectEvent((step: number) => send({ type: 'shown', step }));
    const endStopped = useEffectEvent(end);

    // Never while the reader types (a category's new name): the next step would take the focus. `done` is new for each feed
    // ticked, which starts the wait again.
    useEffect(() => {
        if (!isGoingOn)
            return;

        const timer = setTimeout(goOn, STEP_DONE_MS);

        return () => clearTimeout(timer);
    }, [isGoingOn, done]);

    // A page without any of its controls, an article that didn't load say: on to the next, or the tour would run unseen.
    useEffect(() => {
        if (isPageEmpty)
            goOn();
    }, [isPageEmpty]);

    useEffect(() => {
        if (shownStep !== undefined)
            keepStep(shownStep);
    }, [shownStep]);

    useEffect(() => {
        if (tour.kind !== 'stopped')
            return;

        const timer = setTimeout(endStopped, STOPPED_MS);

        return () => clearTimeout(timer);
    }, [tour.kind]);

    // The page's title takes the focus from the bubble (a story's dot couldn't); anywhere else it stays.
    function end() {
        const focused = document.activeElement;

        if (!focused || focused === document.body || focused.closest('.hint-bubble'))
            focusPageHeading({ href: window.location.pathname, preventScroll: true });

        send({ type: 'end' });
    }

    function openArticle() {
        const link = firstStory();

        send({ type: 'goOn' });

        // Search has led to an article already.
        if (page === 'article')
            return;

        // Pressed as the reader would, so Back leads to its row.
        if (link)
            link.click();
        else if (story)
            router.push(story);
        else
            next([]);
    }

    function openStop(stop: NextStop) {
        if (stop === 'article')
            return openArticle();

        send({ type: 'goOn' });
        router.push(stop === 'discover' ? DISCOVER_PAGE : SUBSCRIPTIONS_PAGE);
    }

    function goHome() {
        send({ type: 'end' });
        router.push(READER_HOME);
    }

    switch (tour.kind) {
        case 'running':
            return current && here && !(done && isTyping) && (
                <HintBubble
                    id={`${tour.page}-${current.index}`}
                    // A followed feed's Follow is no longer one to point at: the bubble stays there, rather than go to the next.
                    target={(done || isFollowing) && tour.page === 'discover' ? null : current.step.target}
                    keepClear={(control) => control.closest('.article-row, .lib-row, [data-bottom-bar]')}
                    isAtStart={current.step.isAtStart}
                    leftClearOf={tour.page === 'article' ? articleWords : undefined}
                    takesFocus={!done}
                    icon={done ? 'mark-read' : 'tour'}
                    title={done ? STEP_DONE : current.step.title}
                    text={current.step.text[pointer]}
                    isTextHeard={done !== null}
                    onEscape={end}
                >
                    {current.total > 1 && <span className="mr-auto text-meta">{current.number} of {current.total}</span>}
                    {current.button !== 'Finish' && <HintLink onClick={end}>{END_TOUR}</HintLink>}
                    <HintButton onClick={() => next(here)}>{current.button}</HintButton>
                </HintBubble>
            );

        case 'asking': {
            const { title, text, yes, no } = QUESTIONS[tour.next];
            const stop = () => send({ type: 'end' });

            return (
                <HintBubble id={`ask-${tour.next}`} target={null} takesFocus icon="mark-read" title={title} text={text} onEscape={stop}>
                    <PagesSeen pages={pages(tour.next)} />
                    <HintLink onClick={stop}>{no}</HintLink>
                    <HintButton onClick={() => openStop(tour.next)}>{yes}</HintButton>
                </HintBubble>
            );
        }

        case 'stopped': {
            const { title, text, no } = stoppedMessage(controls ?? []);

            return (
                <HintBubble id="stopped" target={null} takesFocus title={title} text={text} onEscape={end}>
                    <HintLink onClick={end}>{no}</HintLink>
                </HintBubble>
            );
        }

        case 'goodbye': {
            const { title, text, yes, no } = goodbyeMessage(tour.page, hasMoved);

            return (
                <HintBubble id="goodbye" target={null} takesFocus icon="mark-read" title={title} text={text} onEscape={end}>
                    <PagesSeen pages={pages(null)} />
                    <HintLink onClick={end}>{no}</HintLink>
                    {pathname !== READER_HOME && <HintButton onClick={goHome}>{yes}</HintButton>}
                </HintBubble>
            );
        }

        default:
            return null;
    }
}

// An article's title and trail, also in its bar: their words, not their boxes, which are as wide as the page. Not those of a
// page kept for Back.
function articleWords(): Box[] {
    const parts = Array.from(document.querySelectorAll('main :is(h1, nav ol, nav [dir="auto"])'));

    return parts.filter((part) => part.checkVisibility({ visibilityProperty: true })).map((part) => {
        const words = document.createRange();

        words.selectNodeContents(part);

        return words.getBoundingClientRect();
    });
}

// The tour's pages as small stickers, pressed on once they are done.
function PagesSeen({ pages }: { pages: { page: TourStop; isDone: boolean }[] }) {
    return (
        <span role="img" aria-label={pagesSeenLabel(pages.filter(({ isDone }) => isDone).length, pages.length)} className="hint-pages">
            {pages.map(({ page, isDone }) => (
                <span key={page} data-done={isDone || undefined}>
                    <Icon name={PAGE_STICKERS[page]} />
                </span>
            ))}
        </span>
    );
}
