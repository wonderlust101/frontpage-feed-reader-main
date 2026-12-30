'use client';

// The add-feed dialog: the form, then the new feed's card. Pinned from the top, so the title never moves: what changes
// height (the card, a new category's fields) moves only its bottom, and past the screen's bottom it scrolls inside.

import type { SubscriptionDetail } from '@frontpage/shared';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import { NO_FIELD, type FieldId } from '@/features/categories/fields';
import { leastUsedField, UNCATEGORIZED_NAME } from '@/features/categories/reader-categories';
import { isTopic } from '@/features/discover/match-feeds';
import { AddFeedForm, NEW_CATEGORY, type AddFeedNote } from '@/features/subscriptions/components/add-feed-form';
import { AddressHelp, FeedHelp, FeedHelpToggle } from '@/features/subscriptions/components/feed-help';
import { AlreadyFollowed, hostOf, SubscribeProblem } from '@/features/subscriptions/components/subscribe-problem';
import { subscriptionErrorMessage } from '@/features/subscriptions/subscription-errors';
import { readerFeedHref } from '@/lib/routes';
import type { ReaderLibrary } from '../_hooks/use-reader-library';
import { useAddFeedTip } from '../_hooks/use-add-feed-tip';
import { useScreenMotion } from '../_hooks/use-screen-motion';
import { answerSentence, answerTo, EMPTY_FORM, NO_ADDRESS, searchingStep, slowStep, withoutAddressAnswer, withoutNameAnswer, type FollowedFeed, type FormAnswer, type Step } from '../_lib/add-feed-step';
import { focusPageHeading } from '../_lib/focus-page-heading';
import { articleFromPath, scopeFromPath } from '../_lib/page-scope';
import type { FeedReplace } from '../_lib/replace-feed';
import type { AddFeedOptions } from './add-feed';
import { AddedFeedCard } from './added-feed';
import { NewCategoryFields } from './new-category-fields';
import { TopicResults } from './topic-results';

// A feed added while the dialog was open: the sidebar opens its category and marks its row once the dialog closes.
export interface AddedFeed { feedId: string; categoryId: string | null }

interface AddFeedDialogProps {
    library: ReaderLibrary;
    // The category to start on; undefined: the page's own (a category's or a feed's page), else Uncategorized.
    categoryId: string | null | undefined;
    // A broken feed's site, for its Find New Address…; never sent until the reader asks.
    startAddress?: string;
    // That broken feed, which the first feed added replaces, if the reader leaves its box ticked.
    replaces?: AddFeedOptions['replaces'];
    // `replace`: run by the shell once the dialog has closed, so its toast's Undo is in reach.
    onClosed: (added: AddedFeed[], replace?: FeedReplace) => void;
}

// How long a search runs before the slow-site line shows: past a site with no feed, which takes about 5 s (the server
// tries its usual feed addresses too), so that answer never arrives right behind it.
const SLOW_MS = 8_000;

// The screen a reader moves on to: it slides in from the right; "Add another feed" goes back.
const ADDED = ['added'] as const;

export function AddFeedDialog({ library, categoryId: startOn, startAddress, replaces, onClosed }: AddFeedDialogProps) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const addressRef = useRef<HTMLInputElement>(null);
    const nameRef = useRef<HTMLInputElement>(null);
    const startRef = useRef<HTMLButtonElement>(null);
    const search = useRef<{ cancel: AbortController; slowTimer: ReturnType<typeof setTimeout> } | null>(null);
    const isUndoing = useRef(false);
    const added = useRef<AddedFeed[]>([]);
    const replace = useRef<FeedReplace | null>(null);
    const titleId = useId();
    const router = useRouter();
    const pathname = usePathname();
    const feedback = useFeedbackActions();
    const { destinations } = library;
    const feeds = library.subscriptions.state.subscriptions;
    const [address, setAddress] = useState(startAddress ?? '');
    // A category's id, null (Uncategorized) or NEW_CATEGORY.
    const [categoryId, setCategoryId] = useState(() => (startOn !== undefined ? startOn : pageCategory(pathname, library.categories.state.categories, feeds)));
    const [newName, setNewName] = useState('');
    // Null until the reader picks one: the least used color, as New category in the sidebar starts on.
    const [pickedField, setPickedField] = useState<FieldId | null>(null);
    const [step, setStep] = useState<Step>(EMPTY_FORM);
    // The replace box: ticked or not; null once a feed is added (one replace per dialog), or with nothing to replace.
    const [isReplaceTicked, setReplaceTicked] = useState<boolean | null>(replaces ? true : null);
    // The dialog scrolls inside (a low window with New category… or a topic's feeds) and there is more below: a rule says so.
    const [isMoreBelow, setMoreBelow] = useState(false);
    // Kept out of the step, whose changes move focus to the address: toggling the help leaves focus on its button.
    const [isHelpOpen, setHelpOpen] = useState(false);
    const newField = pickedField ?? leastUsedField(library.categories.state.categories.map((category) => category.color));
    const isSearching = step.kind === 'form' && step.status !== 'idle';
    const replaceBox = replaces && isReplaceTicked !== null ? { title: replaces.title, isTicked: isReplaceTicked, onTickedChange: setReplaceTicked } : null;
    // A broken feed's new address is an address.
    const hasTopic = replaceBox === null && isTopic(address);
    const answer = step.kind === 'form' ? step.answer : null;
    const followed = answer?.kind === 'already' ? answer.feed : null;
    const helpId = `${titleId}-help`;
    const help = answer?.kind === 'refused' ? refusalHelp(answer, helpId) : null;
    const helpToggle = help && <FeedHelpToggle label={help.label} isOpen={isHelpOpen} onToggle={() => setHelpOpen((isOpen) => !isOpen)} controls={helpId} />;
    // A category deleted meanwhile reads as Uncategorized, where its feeds went.
    const categoryOf = (id: string | null) => destinations.find((destination) => destination.id === id) ?? { name: UNCATEGORIZED_NAME, color: NO_FIELD.color };

    function stopSearch() {
        if (!search.current)
            return;

        search.current.cancel.abort();
        clearTimeout(search.current.slowTimer);
        search.current = null;
    }

    useScreenMotion(dialogRef, step.kind, ADDED);
    useAddFeedTip(!startAddress && !replaces);

    // Opens as it mounts (the shell mounts it on each open); leaving stops a search still running.
    useEffect(() => {
        dialogRef.current?.showModal();
        // Selected, so a pasted address replaces a start address.
        addressRef.current?.select();

        return () => stopSearch();
    }, []);

    // Focus follows the step: on the form, the field its last answer is about (the address, or the new category's name);
    // Start reading on the card.
    useEffect(() => {
        if (step.kind === 'added')
            startRef.current?.focus();
        // No answer while in the name: the reader is typing over a refused one, and stays there.
        else if (step.status === 'idle' && (step.answer || document.activeElement !== nameRef.current))
            (step.answer?.kind === 'name' ? nameRef : addressRef).current?.focus();
    }, [step]);

    // A refusal goes under the field it is about, which focus moves back to, reading it out. Focus that never left that
    // field (Enter pressed there) reads nothing, so the refusal is announced instead.
    function refuse(answer: FormAnswer) {
        const field = answer.kind === 'name' ? nameRef.current : addressRef.current;

        if (document.activeElement === field)
            feedback.announce(answerSentence(answer));

        setStep({ ...EMPTY_FORM, answer });
    }

    async function add() {
        if (!address.trim()) {
            refuse({ kind: 'no-address' });

            return;
        }

        setHelpOpen(false);

        const cancel = new AbortController();
        const slowTimer = setTimeout(() => setStep(slowStep), SLOW_MS);

        search.current = { cancel, slowTimer };
        setStep(searchingStep);

        let target = categoryId;
        let created: string | null = null;

        if (categoryId === NEW_CATEGORY) {
            const name = newName.trim();
            const result = await library.categories.create(name, newField === 'none' ? null : newField);

            if ('error' in result) {
                clearTimeout(slowTimer);
                search.current = null;

                if (!cancel.signal.aborted)
                    refuse({ kind: 'name', message: result.error.message });

                return;
            }

            target = result.id;
            created = name;
        }

        const outcome = await library.subscriptions.subscribe(address, target, cancel.signal);

        clearTimeout(slowTimer);

        // The new category stays whatever happened to the feed: the select now shows it, and trying again adds there.
        if (created)
            setCategoryId(target);

        if (outcome.kind === 'cancelled')
            return;

        search.current = null;

        if (outcome.kind === 'added') {
            const { subscription, foundOn } = outcome;

            added.current.push({ feedId: subscription.feedId, categoryId: subscription.categoryId });

            const replacing = isReplaceTicked && replaces ? replaces : null;

            if (replacing)
                replace.current = { oldSubscriptionId: replacing.subscriptionId, newFeedId: subscription.feedId, isReading: false };

            setReplaceTicked(null);
            setStep({ kind: 'added', subscription, foundOn, undoProblem: null, replaces: replacing?.title ?? null });
            // This render's categories are from before a new one was created.
            feedback.announce(`Added ${subscription.title}, filed under ${created ?? categoryOf(subscription.categoryId).name}.`);

            return;
        }

        // A category made for this feed stays whatever the answer, so the note says so.
        refuse(answerTo(outcome, { address, lead: created ? `Created ${created}. ` : '', feeds, categoryOf }));
    }

    // Stop, or the first Escape: the search ends on the server too, and the form is back as it was, address kept.
    function stop() {
        stopSearch();
        setStep(EMPTY_FORM);
        feedback.announce('Stopped.');
    }

    // Against the most the dialog may grow to, not its height now, which may still be gliding there (useScreenMotion).
    // shortcut: measured on scroll, typing and a category change, not on a window resize; a ResizeObserver if that shows.
    function measureMore() {
        const dialog = dialogRef.current;

        if (!dialog)
            return;

        const room = parseFloat(getComputedStyle(dialog).maxHeight) - (dialog.offsetHeight - dialog.clientHeight);

        setMoreBelow(dialog.scrollHeight - dialog.scrollTop - room > 1);
    }

    function changeAddress(next: string) {
        setAddress(next);
        setHelpOpen(false);
        setStep(withoutAddressAnswer);
        requestAnimationFrame(measureMore);
    }

    // "New category…" opens its fields under the select: they scroll into view, but focus stays, since arrow keys on a
    // closed select change it too (focus jumping away mid-browse).
    function changeCategory(next: string | null) {
        setCategoryId(next);
        requestAnimationFrame(() => {
            if (next === NEW_CATEGORY)
                nameRef.current?.scrollIntoView({ block: 'nearest' });

            measureMore();
        });
    }

    function changeName(next: string) {
        setNewName(next);
        setStep(withoutNameAnswer);
    }

    // Focus goes to the feed's page heading once it is there, as a link to it would leave it. A replace still runs, but
    // leaves the reader where they chose.
    function openFeed(feed: FollowedFeed) {
        if (replace.current)
            replace.current.isReading = true;

        router.push(readerFeedHref(feed.slug));
        dialogRef.current?.close();
        focusPageHeading({ href: readerFeedHref(feed.slug), title: feed.title });
    }

    function addAnother() {
        setAddress('');
        setStep(EMPTY_FORM);
    }

    // The card's Undo: the feed goes, and the form is back with its address, to fix and add again.
    async function undo(subscription: SubscriptionDetail) {
        if (isUndoing.current)
            return;

        isUndoing.current = true;

        const failure = await library.subscriptions.takeBack(subscription);

        isUndoing.current = false;

        if (failure) {
            const undoProblem = `Couldn’t remove it. ${subscriptionErrorMessage(failure)}`;

            setStep((now) => (now.kind === 'added' ? { ...now, undoProblem } : now));
            feedback.announce(undoProblem);

            return;
        }

        added.current = added.current.filter((feed) => feed.feedId !== subscription.feedId);

        // The feed that was to replace the broken one is gone, so the broken one stays.
        if (replace.current?.newFeedId === subscription.feedId)
            replace.current = null;

        setStep(EMPTY_FORM);
        feedback.announce(`Removed ${subscription.title}.`);
    }

    return (
        <dialog
            ref={dialogRef}
            // It scrolls itself, so a message in it holds to the foot of what shows (ShellToast).
            data-scrolls
            aria-labelledby={titleId}
            onScroll={measureMore}
            onCancel={(event) => {
                // The first Escape stops a search and keeps the form; the next one closes it.
                if (event.target !== event.currentTarget || !search.current)
                    return;

                event.preventDefault();
                stop();
            }}
            onClose={(event) => {
                // React passes a nested dialog's close up the tree: only this one's own counts. However it closes (Cancel,
                // Escape, opening a feed), a search still running stops, on the server too.
                if (event.target !== event.currentTarget)
                    return;

                stopSearch();
                onClosed(added.current, replace.current ?? undefined);
            }}
            // Side padding and margin stop growing with the text on a narrow screen (large text at 320px), so the form keeps
            // its width; at the usual sizes they are the same as 1.5rem and 2rem. In a low window it takes nearly all of the height.
            // Under a topic's feeds Done's row is the bottom padding, and a focused Follow scrolls clear of it.
            className={`pop-dialog mx-auto mt-[max(3rem,12vh)] mb-auto max-h-[calc(100dvh-max(3rem,12vh)-1rem)] w-[min(32rem,calc(100vw-min(2rem,10vw)))] rounded-stage border-[1.5px] border-ink bg-ground px-[min(1.5rem,7.5vw)] py-6 text-ink shadow-slab backdrop:bg-on-field/45 max-sm:mt-[min(3rem,3dvh)] max-sm:max-h-[calc(100dvh-0.5rem-min(3rem,3dvh))] max-sm:w-[calc(100vw-1rem)] max-sm:max-w-none max-sm:px-[min(1rem,4vw)] max-sm:py-[min(1rem,4vw)] max-sm:has-[form]:pb-0 md:p-8 short:mt-2 short:max-h-[calc(100svh-1rem)] short:pt-3 ${hasTopic ? 'scroll-pb-28 pb-0 md:pb-0' : ''}`}
        >
            {/* Keyed by the screen, so useScreenMotion can slide the new one in over the old one leaving. */}
            <div key={step.kind} data-screen>
                {step.kind === 'form' ? (
                    <AddFeedForm
                        titleId={titleId}
                        addressRef={addressRef}
                        address={address}
                        onAddressChange={changeAddress}
                        categoryId={categoryId}
                        lockedCategoryId={followed?.categoryId}
                        destinations={destinations}
                        onCategoryChange={changeCategory}
                        newCategory={
                            <NewCategoryFields
                                id={titleId}
                                nameRef={nameRef}
                                name={newName}
                                onNameChange={changeName}
                                problem={answer?.kind === 'name' ? answer.message : null}
                                field={newField}
                                onFieldChange={setPickedField}
                                isLocked={isSearching}
                            />
                        }
                        status={step.status}
                        note={answer && noteFor(answer, helpToggle)}
                        help={isHelpOpen && help?.content}
                        topics={hasTopic && <TopicResults text={address} onLeave={() => dialogRef.current?.close()} />}
                        isMoreBelow={isMoreBelow}
                        replaces={replaceBox}
                        onOpenFeed={followed ? () => openFeed(followed) : null}
                        onSubmit={() => void add()}
                        onStop={stop}
                        onCancel={() => dialogRef.current?.close()}
                    />
                ) : (
                    <AddedFeedCard
                        titleId={titleId}
                        startRef={startRef}
                        subscription={step.subscription}
                        foundOn={step.foundOn}
                        address={address}
                        category={categoryOf(step.subscription.categoryId)}
                        undoProblem={step.undoProblem}
                        replaces={step.replaces}
                        onStartReading={() => openFeed(step.subscription)}
                        onAddAnother={addAnother}
                        onUndo={() => void undo(step.subscription)}
                        onDone={() => dialogRef.current?.close()}
                    />
                )}
            </div>
            {isMoreBelow && !hasTopic && step.kind === 'form' && (
                // The bottom padding's strip (sticky insets count from inside the padding), a rule along its top: the fields scroll
                // under it. Its negative margin keeps the scroll length the same with it or without.
                <div aria-hidden="true" className="pointer-events-none max-sm:hidden sticky -bottom-6 z-10 -mx-[min(1.5rem,7.5vw)] -mb-6 h-6 border-t border-edge bg-ground md:-bottom-8 md:-mx-8 md:-mb-8 md:h-8" />
            )}
        </dialog>
    );
}

// An answer as the address's note, drawn on each render, so its help toggle shows its state. The name's is under the name.
function noteFor(answer: FormAnswer, helpToggle: ReactNode): AddFeedNote | null {
    switch (answer.kind) {
        case 'no-address':
            return { tone: 'error', content: NO_ADDRESS };
        case 'name':
            return null;
        case 'already':
            return { tone: 'info', content: <span className="min-w-0">{answer.lead}<AlreadyFollowed category={answer.category} /></span> };
        case 'refused':
            return { tone: 'error', content: <span className="min-w-0">{answer.lead}<SubscribeProblem failure={answer.failure} address={answer.address} help={helpToggle} /></span> };
    }
}

// What a refusal's toggle says and opens, for the two a reader can do something about.
function refusalHelp({ failure, address }: Extract<FormAnswer, { kind: 'refused' }>, id: string) {
    if (failure.code === 'not_a_feed')
        return { label: 'How to Find One?', content: <FeedHelp id={id} site={hostOf(address)} /> };

    return failure.code === 'blocked_url' ? { label: 'What Works?', content: <AddressHelp id={id} /> } : null;
}

// The category a list page is about: a category's page, or a feed's page (its category); null elsewhere (an article
// too) and for Uncategorized, whose reserved slug no category has.
function pageCategory(pathname: string, categories: { id: string; slug: string }[], feeds: { slug: string; categoryId: string | null }[]): string | null {
    const scope = articleFromPath(pathname) ? null : scopeFromPath(pathname);

    if (scope?.kind === 'category')
        return categories.find((category) => category.slug === scope.slug)?.id ?? null;

    return scope?.kind === 'feed' ? (feeds.find((feed) => feed.slug === scope.slug)?.categoryId ?? null) : null;
}
