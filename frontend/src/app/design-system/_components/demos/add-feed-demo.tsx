'use client';

// The add-feed dialog's states side by side, in its frame but not as a modal: the form's states (searching, a feed
// already followed, no feed with its help, a site that blocks readers, a new category) and the card a new feed turns into (healthy, and stale).

import type { ReactNode } from 'react';
import { TextField } from '@/components/ui/text-field';
import { FieldPicker } from '@/features/categories/components/field-picker';
import { AddedCard } from '@/features/subscriptions/components/added-card';
import { AddFeedForm, NEW_CATEGORY, type AddFeedNote, type AddFeedStatus } from '@/features/subscriptions/components/add-feed-form';
import { FeedHelp, FeedHelpToggle } from '@/features/subscriptions/components/feed-help';
import { AlreadyFollowed, SubscribeProblem } from '@/features/subscriptions/components/subscribe-problem';

const DESTINATIONS = [
    { id: 'design', name: 'Design', color: 'var(--color-field-sky)' },
    { id: 'frontend', name: 'Frontend', color: 'var(--color-field-coral)' },
    { id: null, name: 'Uncategorized', color: 'var(--color-field-none)' },
];

const NO_FEED = { status: 422, code: 'not_a_feed', retryable: false } as const;
const BLOCKED = { status: 502, code: 'http_4xx', retryable: false, upstreamStatus: 403 } as const;

interface State {
    label: string;
    address: string;
    status: AddFeedStatus;
    note: AddFeedNote | null;
    // A followed feed: the select shows its category, locked, and the main button opens it.
    followedIn?: string;
    isNew?: boolean;
    help?: ReactNode;
}

const STATES: State[] = [
    { label: 'Ready', address: '', status: 'idle', note: null },
    { label: 'Searching (Stop keeps the form)', address: 'smashingmagazine.com', status: 'slow', note: null },
    {
        label: 'Already followed (shows where)',
        address: 'joshwcomeau.com',
        status: 'idle',
        note: { tone: 'info', content: <AlreadyFollowed category={{ name: 'Frontend', color: 'var(--color-field-coral)' }} /> },
        followedIn: 'frontend',
    },
    {
        label: 'No feed, its help open',
        address: 'example.com',
        status: 'idle',
        note: {
            tone: 'error',
            content: <SubscribeProblem failure={NO_FEED} address="example.com" help={<FeedHelpToggle label="How to Find One?" isOpen onToggle={noop} controls="demo-feed-help" />} />,
        },
        help: <FeedHelp id="demo-feed-help" site="example.com" />,
    },
    {
        label: 'Site blocks feed readers (403)',
        address: 'uxdesign.cc',
        status: 'idle',
        note: { tone: 'error', content: <SubscribeProblem failure={BLOCKED} address="uxdesign.cc" /> },
    },
    { label: 'New category… (grows downward)', address: 'sidebar.io', status: 'idle', note: null, isNew: true },
];

function noop() {}

export function AddFeedDemo() {
    return (
        <div className="grid gap-6 lg:grid-cols-2">
            {STATES.map((state) => (
                <Frame key={state.label} label={state.label}>
                    <AddFeedForm
                        titleId={`demo-add-feed-${state.label.replace(/\W+/g, '-').toLowerCase()}`}
                        address={state.address}
                        onAddressChange={noop}
                        categoryId={state.isNew ? NEW_CATEGORY : 'design'}
                        lockedCategoryId={state.followedIn}
                        destinations={DESTINATIONS}
                        onCategoryChange={noop}
                        newCategory={<NewCategoryFields />}
                        help={state.help}
                        status={state.status}
                        note={state.note}
                        onOpenFeed={state.followedIn ? noop : null}
                        onSubmit={noop}
                        onStop={noop}
                        onCancel={noop}
                    />
                </Frame>
            ))}
            <Frame label="Added (fits what it says)">
                <AddedCard
                    titleId="demo-added-card"
                    feedId="155ebd77"
                    title="NN/g latest articles and announcements"
                    description="The latest articles and announcements from Nielsen Norman Group"
                    category={{ name: 'Design', color: 'var(--color-field-sky)' }}
                    details="20 articles · latest Dec 4"
                    onStartReading={noop}
                    onAddAnother={noop}
                    onUndo={noop}
                    onDone={noop}
                />
            </Frame>
            <Frame label="Added, a stale feed">
                <AddedCard
                    titleId="demo-added-stale"
                    feedId="2b8e41c0"
                    title="Frank Chimero"
                    description={null}
                    category={{ name: 'Design', color: 'var(--color-field-sky)' }}
                    details="12 articles · found on frankchimero.com"
                    health="stale"
                    healthLabel="Quiet since June"
                    onStartReading={noop}
                    onAddAnother={noop}
                    onUndo={noop}
                    onDone={noop}
                />
            </Frame>
        </div>
    );
}

// As the dialog fills the form's new-category slot.
function NewCategoryFields() {
    return (
        <div className="mt-5 flex flex-col gap-5">
            <TextField id="demo-new-category-name" label="Category name" defaultValue="Reading list" />
            <div className="flex flex-col gap-2">
                <p aria-hidden="true" className="text-ui font-semibold">
                    Color
                </p>
                <FieldPicker saves="on-change" layout="wrap" name="demo-new-category-color" legend="Reading list" value="leaf" onChange={noop} />
            </div>
        </div>
    );
}

function Frame({ label, children }: { label: string; children: ReactNode }) {
    return (
        <figure className="flex flex-col gap-2">
            <figcaption className="text-meta text-muted">{label}</figcaption>
            <div className="grid flex-1 rounded-stage border-[1.5px] border-ink bg-ground p-6 *:col-start-1 *:row-start-1 md:p-8">{children}</div>
        </figure>
    );
}
