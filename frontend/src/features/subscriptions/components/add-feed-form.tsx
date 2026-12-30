// The add-feed form. Two lines stay reserved under the address for its note (or the slow-site line) and each button is as
// wide as its longest label, so nothing moves between states, except "New category…" and a topic's feeds, which grow it downward.

import type { FormEvent, ReactNode, Ref } from 'react';
import { ACTION_BUTTON, ACTION_ROW } from '@/components/ui/action-row';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Icon } from '@/components/ui/icon';
import { Select } from '@/components/ui/select';
import { TextField } from '@/components/ui/text-field';
import type { FeedDestination } from '../reader-subscriptions';

// `searching` locks the fields while the server looks; `slow` is the same after a few seconds, with a note.
export type AddFeedStatus = 'idle' | 'searching' | 'slow';

// What shows under the address in place of the hint: a problem to fix (red), or a fact (ink), like a feed already followed.
export interface AddFeedNote { tone: 'error' | 'info'; content: ReactNode }

// The select's value for "New category…", beside the categories' ids (uuids) and null (Uncategorized).
export const NEW_CATEGORY = 'new';

interface AddFeedFormProps {
    titleId: string;
    addressRef?: Ref<HTMLInputElement>;
    address: string;
    onAddressChange: (address: string) => void;
    // A category's id, null (Uncategorized) or NEW_CATEGORY.
    categoryId: string | null;
    // A followed feed's category, shown (locked) in place of the reader's choice, which comes back with a new address.
    lockedCategoryId?: string | null;
    destinations: FeedDestination[];
    onCategoryChange: (categoryId: string | null) => void;
    // The new category's fields, drawn under the select while "New category…" is chosen.
    newCategory: ReactNode;
    // Help opened from the address's note, drawn under the field.
    help?: ReactNode;
    // What a topic found, in place of the category and Add Feed: each feed has its own Follow.
    topics?: ReactNode;
    // More of them under Done: a rule along its top says so.
    isMoreBelow?: boolean;
    // A broken feed the new one can replace (its Find New Address…): a box under the address, ticked to start. Only an
    // address will do for it.
    replaces?: { title: string; isTicked: boolean; onTickedChange: (isTicked: boolean) => void } | null;
    status: AddFeedStatus;
    note: AddFeedNote | null;
    // Set when the address is a feed the reader follows: the main button opens it instead of adding it.
    onOpenFeed: (() => void) | null;
    onSubmit: () => void;
    // Stops the search and keeps the form, while one runs.
    onStop: () => void;
    onCancel: () => void;
}

// The Uncategorized option's value: a select's values are strings.
const NO_CATEGORY = '';

// It brings the dialog's bottom padding with it (add-feed-dialog.tsx), and its ground lies over the padding at its sides, so no
// feed shows under it or a tilted icon beside it.
const DONE_ROW = 'sticky bottom-0 mt-5.5 pt-2.5 pb-6 before:absolute before:-inset-x-[min(1.5rem,7.5vw)] before:inset-y-0 before:-z-1 before:bg-ground max-sm:before:-inset-x-[min(1rem,4vw)] md:pb-8 md:before:-inset-x-8 short:pb-3';

const ADDRESS_OR_TOPIC = { label: 'Address or topic', example: 'nngroup.com or cooking', hint: 'Paste a site’s address, or type a topic like cooking.' };
const ADDRESS_ONLY = { label: 'Site or feed address', example: 'nngroup.com', hint: 'Paste a blog or site’s address. We’ll find its feed if it has one.' };

export function AddFeedForm(props: AddFeedFormProps) {
    const { titleId, addressRef, address, onAddressChange, categoryId, lockedCategoryId, destinations, onCategoryChange, newCategory, status, note } = props;
    const { help, topics, isMoreBelow, replaces, onOpenFeed, onSubmit, onStop, onCancel } = props;
    const isSearching = status !== 'idle';
    const words = replaces ? ADDRESS_ONLY : ADDRESS_OR_TOPIC;
    const primary = isSearching ? 'searching' : onOpenFeed ? 'open' : 'add';
    const hint = (
        // A phone's room is short: open help takes the lines kept for the note, and so do a topic's feeds in a low window.
        <span className={`block min-h-[2lh] ${help ? 'max-sm:hidden' : ''} ${topics ? 'short:hidden' : ''}`}>
            {note?.tone === 'info' ? (
                <span className="flex items-start gap-1.5 font-semibold text-ink">
                    <Icon name="info" size="inline" className="mt-0.5" />
                    <span>{note.content}</span>
                </span>
            ) : (
                status !== 'slow' && words.hint
            )}
            {/* Always there, so the slow-site line is read out as it appears. */}
            <span role="status">{status === 'slow' && 'Some sites are slow. Still looking.'}</span>
        </span>
    );

    function submit(event: FormEvent) {
        event.preventDefault();

        if (isSearching || topics)
            return;

        if (onOpenFeed)
            onOpenFeed();
        else
            onSubmit();
    }

    return (
        <form noValidate onSubmit={submit} className="@container flex flex-col">
            <h2 id={titleId} className="type-headline short:type-title">
                Add a Feed
            </h2>
            <TextField
                ref={addressRef}
                id={`${titleId}-address`}
                data-tour="add-address"
                label={words.label}
                className="mt-6 max-sm:mt-3 short:mt-2"
                // Plain text, as a topic is no address, and no inputMode="url": an iPhone's keyboard for addresses has no space bar.
                // The rest is what type="url" would do for one.
                type="text"
                autoCapitalize="none"
                autoCorrect="off"
                // On a short phone the keyboard covers Add feed: its own key says Go and submits.
                enterKeyHint="go"
                autoComplete="off"
                spellCheck={false}
                placeholder={words.example}
                value={address}
                onChange={(event) => onAddressChange(event.target.value)}
                // Read-only rather than disabled, so a reader who pressed Enter in it keeps their place.
                readOnly={isSearching}
                hint={hint}
                error={note?.tone === 'error' ? note.content : undefined}
            />
            {help}
            {replaces && (
                // Its hint promises no Undo: the server can't always keep one (too many read marks), and the toast says so.
                <Checkbox
                    id={`${titleId}-replace`}
                    label={`Replace ${replaces.title}`}
                    hint="We’ll unsubscribe you from the broken feed once this one’s added."
                    className="mt-4 wrap-anywhere pointer-coarse:min-h-11"
                    checked={replaces.isTicked}
                    onChange={(event) => replaces.onTickedChange(event.target.checked)}
                    disabled={isSearching}
                />
            )}
            {topics || (
                <>
                    <Select
                        id={`${titleId}-category`}
                        label="Category"
                        className="mt-5 max-sm:mt-3"
                        value={(lockedCategoryId !== undefined ? lockedCategoryId : categoryId) ?? NO_CATEGORY}
                        onChange={(event) => onCategoryChange(event.target.value === NO_CATEGORY ? null : event.target.value)}
                        // A feed already followed stays where it is filed: Open feed doesn't move it.
                        disabled={isSearching || onOpenFeed !== null}
                    >
                        {destinations.map((destination) => (
                            <option key={destination.id ?? NO_CATEGORY} value={destination.id ?? NO_CATEGORY}>
                                {destination.name}
                            </option>
                        ))}
                        <option value={NEW_CATEGORY}>New category…</option>
                    </Select>
                    {categoryId === NEW_CATEGORY && newCategory}
                </>
            )}
            {/* The main button first, as Tab reaches it, on the right of Cancel. On a phone it takes the room and the row stays in
                sight; with no room for both (large text) it is on top, each full width, and they scroll with the form. Done
                stands alone, so it stays in sight on every screen. */}
            <div className={`${ACTION_ROW} ${topics ? DONE_ROW : 'mt-auto pt-8 max-sm:@min-[19em]:sticky'} max-sm:bottom-0 max-sm:mt-3.5 max-sm:flex max-sm:flex-row-reverse max-sm:flex-wrap max-sm:gap-2.5 max-sm:bg-ground max-sm:pt-2.5 max-sm:pb-[min(1rem,4vw)]`}>
                {topics && isMoreBelow && <span aria-hidden="true" className="absolute -inset-x-[min(1.5rem,7.5vw)] top-0 border-t border-edge max-sm:hidden md:-inset-x-8" />}
                {!topics && (
                    <Button type="submit" aria-busy={isSearching || undefined} className={`${ACTION_BUTTON} max-sm:flex-[999_1_12rem]`}>
                        <span className="grid">
                            <StackedLabel isShown={primary === 'add'}>
                                <Icon name="add-feed" />
                                Add Feed
                            </StackedLabel>
                            <StackedLabel isShown={primary === 'searching'}>
                                <Icon name="loading" className="motion-safe:animate-spin" />
                                Finding the Feed…
                            </StackedLabel>
                            <StackedLabel isShown={primary === 'open'}>
                                Open Feed
                                <Icon name="forward" />
                            </StackedLabel>
                        </span>
                    </Button>
                )}
                <Button variant="secondary" className={`${ACTION_BUTTON} max-sm:flex-auto`} onClick={isSearching ? onStop : onCancel}>
                    {topics ? (
                        'Done'
                    ) : (
                        <span className="grid">
                            <StackedLabel isShown={!isSearching}>Cancel</StackedLabel>
                            <StackedLabel isShown={isSearching}>Stop</StackedLabel>
                        </span>
                    )}
                </Button>
            </div>
        </form>
    );
}

// Every label holds its place in one grid cell, so the button keeps the width of the longest.
function StackedLabel({ isShown, children }: { isShown: boolean; children: ReactNode }) {
    return (
        <span aria-hidden={!isShown || undefined} className={`col-start-1 row-start-1 inline-flex items-center justify-center gap-2 ${isShown ? '' : 'invisible'}`}>
            {children}
        </span>
    );
}
