'use client';

// On top of a page of the tour, in the place and shape of the email notice: its offer the first time the page opens, or the
// rest of a tour that was left halfway. It never starts by itself.

import { useQuery } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useRef } from 'react';
import { flushSync } from 'react-dom';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { dueHint } from '@/features/hints/due-hint';
import { useControls } from '@/features/hints/hooks/use-controls';
import { stepsLeft } from '@/features/hints/tour-state';
import { DECLINED, HINT_OF, offerMessage, resumeMessage, stoppedMessage, TOUR_STEPS, type TourPage } from '@/features/hints/tour-steps';
import { isMotionReduced } from '@/lib/preferences/reduced-motion';
import { tokenEasing } from '@/lib/token-easing';
import { useTour } from '../_hooks/use-tour';
import { useVerifyDue } from '../_hooks/use-verify-due';
import { focusPageHeading } from '../_lib/focus-page-heading';
import { useLibrarySource } from '../_lib/library-source';
import { useTourStore } from '../_lib/tour-store';

interface TourNoteProps {
    page: TourPage;
    // The reader came to do something here, so only the rest of a tour is offered.
    hasJob?: boolean;
}

interface NoteProps extends TourNoteProps { feeds: number }

const DECLINED_MS = 6000;

// What a page is taken to have until it has settled.
const EVERY_CONTROL = Object.values(TOUR_STEPS).flat().map((step) => step.target);

// Its room to the page around it, beside the gap each page has already.
const PLACE: Record<TourPage, string> = { 'front-page': 'mb-2', article: 'mt-4', subscriptions: 'mb-5' };

// The front page's offer is one line on a phone, with a cross for No Thanks, so the first story stays in sight; the button goes
// under the words where even that is too narrow (320px, or large text).
const SLIM = {
    grid: 'max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:gap-2 max-sm:py-2 max-sm:pr-1 max-sm:pl-3.5 max-sm:leading-[1.3] @max-[21.8em]:grid-cols-1 @max-[21.8em]:pr-3.5',
    rest: 'max-sm:hidden',
    actions: 'max-sm:col-auto max-sm:flex-nowrap max-sm:gap-2',
    yes: 'max-sm:min-h-12 max-sm:flex-none @max-[21.8em]:flex-1',
    no: 'max-sm:grid max-sm:size-12 max-sm:place-items-center max-sm:p-0',
};

export function TourNote({ page, hasJob }: TourNoteProps) {
    const { subscriptions } = useLibrarySource();
    const { data } = useQuery(subscriptions);
    const feeds = data?.subscriptions.length ?? 0;
    const due = useDueNote({ page, hasJob, feeds }, null);

    // Apart, so a page with nothing to offer watches nothing.
    return due && <Note page={page} hasJob={hasJob} feeds={feeds} />;
}

function Note({ page, hasJob, feeds }: NoteProps) {
    const controls = useControls(page, page);
    const due = useDueNote({ page, hasJob, feeds }, controls);
    const { tour, start, send } = useTour();
    const feedback = useFeedbackActions();
    const store = useTourStore();
    const noteRef = useRef<HTMLElement>(null);
    const isOffer = due === 'offer';
    const isOfferShown = isOffer && controls !== null;
    const steps = stepsLeft(page, tour.kind === 'paused' ? tour.step : 0, controls ?? EVERY_CONTROL).length;

    // Once: it stands above the title, where the focus starts, so a screen reader would pass it by.
    const tell = useEffectEvent(() => {
        const { told } = store.getState();

        if (told.includes(page))
            return;

        const { title, text } = offerMessage(page, steps);

        store.setState({ told: [...told, page] });
        feedback.announce(`${title} ${text}`);
    });

    useEffect(() => {
        if (isOfferShown)
            tell();
    }, [isOfferShown]);

    if (!due)
        return null;

    const { title, text, yes, no } = isOffer ? offerMessage(page, steps) : resumeMessage(steps);
    const slim = isOffer && page === 'front-page' ? SLIM : null;

    function answerYes() {
        closeNote(noteRef.current, () => (isOffer ? start(page) : send({ type: 'resume' })));
    }

    function answerNo() {
        closeNote(noteRef.current, () => send(isOffer ? { type: 'decline', page } : { type: 'end' }));

        if (isOffer)
            feedback.show({ tone: 'done', icon: 'account', lead: DECLINED, message: stoppedMessage(controls ?? []).text, windowMs: DECLINED_MS, refocus: focusTitle });
    }

    return (
        // Until the page has settled only its place is there, so nothing moves when it shows.
        <section ref={noteRef} aria-label="Tour" className={`@container rounded-control border-[1.5px] border-control-edge bg-control-fill text-ui ${PLACE[page]} ${controls ? '' : 'invisible'}`}>
            <div className={`grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-3 px-3 py-2.5 @min-[40em]:grid-cols-[auto_minmax(0,1fr)_auto] ${slim?.grid ?? ''}`}>
                <span aria-hidden="true" className={`grid size-11 -rotate-5 place-items-center rounded-full border-2 border-on-field bg-field-lemon text-on-field ${slim?.rest ?? ''}`}>
                    <Icon name="tour" className="size-[55%]! stroke-2" />
                </span>
                <p className="text-pretty">
                    <strong className="font-semibold">{title}</strong>
                    <span className={slim?.rest}> {text}</span>
                </p>
                <div className={`col-span-full flex flex-wrap items-center gap-x-3 gap-y-1 @min-[40em]:col-span-1 ${slim?.actions ?? ''}`}>
                    <Button
                        variant="secondary"
                        size="compact"
                        onClick={answerYes}
                        className={`h-auto! min-h-9 justify-center py-1 @max-[40em]:min-h-11 pointer-coarse:min-h-11 ${isOffer ? '@max-[40em]:flex-[1_1_8rem]' : ''} ${slim?.yes ?? ''}`}
                    >
                        {yes}
                    </Button>
                    <button
                        type="button"
                        onClick={answerNo}
                        className={`min-h-11 px-2 font-semibold whitespace-nowrap underline decoration-1 underline-offset-4 hover:decoration-2 ${slim?.no ?? ''}`}
                    >
                        <span className={slim ? 'max-sm:sr-only' : undefined}>{no}</span>
                        {slim && <Icon name="close" className="sm:hidden" />}
                    </button>
                </div>
            </div>
        </section>
    );
}

// Which of the two is due here. Not before "Verify your email" is closed, which only the front page shows.
function useDueNote({ page, hasJob, feeds }: NoteProps, controls: readonly string[] | null): 'offer' | 'resume' | null {
    const { tour, isSeen } = useTour();
    const verify = useVerifyDue();
    const seen = isSeen(HINT_OF[page]) ? [HINT_OF[page]] : [];
    const due = dueHint({ verify, tour, seen, page, feeds, controls: controls ?? EVERY_CONTROL, hasJob });

    return due === 'offer' || due === 'resume' ? due : null;
}

// Its words fade first, then what is under it glides up into its room. The focus goes to the page's title.
function closeNote(note: HTMLElement | null, answer: () => void) {
    const below = note && !isMotionReduced() ? shownAfter(note).map((element) => ({ element, top: element.getBoundingClientRect().top })) : [];
    const box = note?.getBoundingClientRect();
    const ghost = note?.cloneNode(true) as HTMLElement | undefined;

    flushSync(answer);
    focusTitle();

    if (!box || !ghost || below.length === 0)
        return;

    const easing = tokenEasing('out');

    ghost.inert = true;
    Object.assign(ghost.style, {
        position: 'absolute',
        margin: '0',
        left: `${box.left + window.scrollX}px`,
        top: `${box.top + window.scrollY}px`,
        width: `${box.width}px`,
        height: `${box.height}px`,
    });
    document.body.append(ghost);
    void ghost.animate({ opacity: [1, 0] }, { duration: 90, easing, fill: 'forwards' }).finished.finally(() => ghost.remove());

    for (const { element, top } of below)
        element.animate({ translate: [`0 ${top - element.getBoundingClientRect().top}px`, '0 0'] }, { duration: 200, delay: 60, easing, fill: 'backwards' });
}

// Everything the page draws after the note, also outside the box it is in.
function shownAfter(note: HTMLElement): HTMLElement[] {
    const after: HTMLElement[] = [];

    for (let box: Element | null = note; box && box.tagName !== 'MAIN'; box = box.parentElement) {
        for (let next = box.nextElementSibling; next; next = next.nextElementSibling) {
            if (next instanceof HTMLElement && next.checkVisibility())
                after.push(next);
        }
    }

    return after;
}

function focusTitle() {
    focusPageHeading({ href: window.location.pathname, preventScroll: true });
}
