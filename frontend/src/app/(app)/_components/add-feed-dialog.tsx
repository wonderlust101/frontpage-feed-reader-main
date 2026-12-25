'use client';

// The add-feed dialog: the form, then the new feed's card. Pinned from the top, so the title never moves: what changes
// height (the card, a new category's fields) moves only its bottom, and past the screen's bottom it scrolls inside.

import type { SubscriptionDetail } from '@frontpage/shared';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import { NO_FIELD, type FieldId } from '@/features/categories/fields';
import { leastUsedField, UNCATEGORIZED_NAME } from '@/features/categories/reader-categories';
import { AddFeedForm, NEW_CATEGORY, type AddFeedNote, type AddFeedStatus } from '@/features/subscriptions/components/add-feed-form';
import { AddressHelp, FeedHelp, FeedHelpToggle } from '@/features/subscriptions/components/feed-help';
import { AlreadyFollowed, alreadyFollowedSentence, hostOf, problemSentence, SubscribeProblem } from '@/features/subscriptions/components/subscribe-problem';
import { subscriptionErrorMessage } from '@/features/subscriptions/subscription-errors';
import type { RequestFailure } from '@/lib/api/browser';
import { readerFeedHref } from '@/lib/routes';
import type { ReaderLibrary } from '../_hooks/use-reader-library';
import { useScreenMotion } from '../_hooks/use-screen-motion';
import { focusPageHeading } from '../_lib/focus-page-heading';
import { articleFromPath, scopeFromPath } from '../_lib/page-scope';
import type { FeedReplace } from '../_lib/replace-feed';
import type { AddFeedOptions } from './add-feed';
import { AddedFeedCard } from './added-feed';
import { NewCategoryFields } from './new-category-fields';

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

interface Feed { feedId: string; slug: string; title: string; categoryId: string | null }

type Step =
    // `followed`: the address is a feed the reader follows, which the main button opens. `nameProblem`: why the new
    // category's name can't be used.
    | { kind: 'form'; status: AddFeedStatus; note: AddFeedNote | null; followed: Feed | null; nameProblem: string | null; refusal: Refusal | null }
    // `replaces`: the broken feed's title, when this feed replaces it.
    | { kind: 'added'; subscription: SubscriptionDetail; foundOn: string | null; undoProblem: string | null; replaces: string | null };

// Why the server refused the feed, drawn as the address's note on each render, so its help toggle shows its state.
interface Refusal { failure: RequestFailure; address: string; lead: string }

const EMPTY_FORM: Extract<Step, { kind: 'form' }> = { kind: 'form', status: 'idle', note: null, followed: null, nameProblem: null, refusal: null };

// How long a search runs before the slow-site line shows: past a site with no feed, which takes about 5 s (the server
// tries its usual feed addresses too), so that answer never arrives right behind it.
const SLOW_MS = 8_000;

// The screen a reader moves on to: it slides in from the right; "Add another feed" goes back.
const ADDED = ['added'] as const;

const NO_ADDRESS = 'Paste a site’s or feed’s address first.';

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
    // The dialog scrolls inside (a short phone with New category… open) and there is more below: a rule says so.
    const [isMoreBelow, setMoreBelow] = useState(false);
    // Kept out of the step, whose changes move focus to the address: toggling the help leaves focus on its button.
    const [isHelpOpen, setHelpOpen] = useState(false);
    const newField = pickedField ?? leastUsedField(library.categories.state.categories.map((category) => category.color));
    const isSearching = step.kind === 'form' && step.status !== 'idle';
    const replaceBox = replaces && isReplaceTicked !== null ? { title: replaces.title, isTicked: isReplaceTicked, onTickedChange: setReplaceTicked } : null;
    const followed = step.kind === 'form' ? step.followed : null;
    const refusal = step.kind === 'form' ? step.refusal : null;
    const helpId = `${titleId}-help`;
    const help = refusal && refusalHelp(refusal, helpId);
    const refusalNote: AddFeedNote | null = refusal && {
        tone: 'error',
        content: (
            <span className="min-w-0">
                {refusal.lead}
                <SubscribeProblem
                    failure={refusal.failure}
                    address={refusal.address}
                    help={help && <FeedHelpToggle label={help.label} isOpen={isHelpOpen} onToggle={() => setHelpOpen((isOpen) => !isOpen)} controls={helpId} />}
                />
            </span>
        ),
    };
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
        else if (step.status === 'idle')
            (step.nameProblem ? nameRef : addressRef).current?.focus();
    }, [step]);

    // A refusal goes under the field it is about, which focus moves back to, reading it out. Focus that never left that
    // field (Enter pressed there) reads nothing, so the refusal is announced instead.
    function refuse(next: Extract<Step, { kind: 'form' }>, sentence: string) {
        const field = next.nameProblem ? nameRef.current : addressRef.current;

        if (document.activeElement === field)
            feedback.announce(sentence);

        setStep(next);
    }

    async function add() {
        if (!address.trim()) {
            refuse({ ...EMPTY_FORM, note: { tone: 'error', content: NO_ADDRESS } }, NO_ADDRESS);

            return;
        }

        setHelpOpen(false);

        const cancel = new AbortController();
        const slowTimer = setTimeout(() => setStep((now) => (now.kind === 'form' && now.status === 'searching' ? { ...EMPTY_FORM, status: 'slow' } : now)), SLOW_MS);

        search.current = { cancel, slowTimer };
        // The last refusal stays until this answer is in, or the site turns out slow.
        setStep((now) => ({ ...EMPTY_FORM, ...(now.kind === 'form' && { note: now.note, refusal: now.refusal }), status: 'searching' }));

        let target = categoryId;
        let created: string | null = null;

        if (categoryId === NEW_CATEGORY) {
            const name = newName.trim();
            const result = await library.categories.create(name, newField === 'none' ? null : newField);

            if ('error' in result) {
                clearTimeout(slowTimer);
                search.current = null;

                if (!cancel.signal.aborted)
                    refuse({ ...EMPTY_FORM, nameProblem: result.error.message }, result.error.message);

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
        const lead = created ? `Created ${created}. ` : '';

        if (outcome.kind === 'already') {
            const followed = feeds.find((feed) => feed.id === outcome.subscriptionId);
            const category = categoryOf(followed?.categoryId ?? null);

            refuse(
                {
                    ...EMPTY_FORM,
                    note: {
                        tone: 'info',
                        content: (
                            <span className="min-w-0">
                                {lead}
                                <AlreadyFollowed category={category} />
                            </span>
                        ),
                    }, followed: followed ? { feedId: followed.feedId, slug: followed.slug, title: followed.title, categoryId: followed.categoryId } : null },
                `${lead}${alreadyFollowedSentence(category.name)}`,
            );

            return;
        }

        refuse({ ...EMPTY_FORM, refusal: { failure: outcome.failure, address, lead } }, `${lead}${problemSentence(outcome.failure, address)}`);
    }

    // Stop, or the first Escape: the search ends on the server too, and the form is back as it was, address kept.
    function stop() {
        stopSearch();
        setStep(EMPTY_FORM);
        feedback.announce('Stopped.');
    }

    // A changed address is a new question: the last answer goes, and the main button adds again.
    function changeAddress(next: string) {
        setAddress(next);
        setHelpOpen(false);

        if (step.kind === 'form' && (step.note || step.refusal || step.followed))
            setStep(EMPTY_FORM);
    }

    // shortcut: measured on scroll and on a category change, not on a window resize; a ResizeObserver if that shows.
    function measureMore() {
        const dialog = dialogRef.current;

        setMoreBelow(dialog !== null && dialog.scrollHeight - dialog.scrollTop - dialog.clientHeight > 1);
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

        if (step.kind === 'form' && step.nameProblem)
            setStep({ ...step, nameProblem: null });
    }

    // Focus goes to the feed's page heading once it is there, as a link to it would leave it. A replace still runs, but
    // leaves the reader where they chose.
    function openFeed(feed: Feed) {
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
            // its width; at the usual sizes they are the same as 1.5rem and 2rem.
            className="pop-dialog mx-auto mt-[max(3rem,12vh)] mb-auto max-h-[calc(100dvh-max(3rem,12vh)-1rem)] w-[min(32rem,calc(100vw-min(2rem,10vw)))] rounded-stage border-[1.5px] border-ink bg-ground px-[min(1.5rem,7.5vw)] py-6 text-ink shadow-slab backdrop:bg-on-field/45 max-sm:mt-[min(3rem,3dvh)] max-sm:max-h-[calc(100dvh-0.5rem-min(3rem,3dvh))] max-sm:w-[calc(100vw-1rem)] max-sm:max-w-none max-sm:px-[min(1rem,4vw)] max-sm:py-[min(1rem,4vw)] max-sm:has-[form]:pb-0 md:p-8"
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
                                problem={step.nameProblem}
                                field={newField}
                                onFieldChange={setPickedField}
                                isLocked={isSearching}
                            />
                        }
                        status={step.status}
                        note={refusalNote ?? step.note}
                        help={isHelpOpen && help?.content}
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
            {isMoreBelow && step.kind === 'form' && (
                // The bottom padding's strip (sticky insets count from inside the padding), a rule along its top: the fields scroll
                // under it. Its negative margin keeps the scroll length the same with it or without.
                <div aria-hidden="true" className="pointer-events-none max-sm:hidden sticky -bottom-6 z-10 -mx-[min(1.5rem,7.5vw)] -mb-6 h-6 border-t border-edge bg-ground md:-bottom-8 md:-mx-8 md:-mb-8 md:h-8" />
            )}
        </dialog>
    );
}

// What a refusal's toggle says and opens, for the two a reader can do something about.
function refusalHelp({ failure, address }: Refusal, id: string) {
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
