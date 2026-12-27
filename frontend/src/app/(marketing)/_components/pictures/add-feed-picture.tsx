// Row 6: the shipped Add a Feed form, the card that answers, and on wide screens the feed's page. In its scene the address
// is typed, looked for and found.

import { useId } from 'react';
import { FeedSticker } from '@/components/ui/feed-sticker';
import { AddFeedForm, type AddFeedStatus } from '@/features/subscriptions/components/add-feed-form';
import { AddedCard } from '@/features/subscriptions/components/added-card';
import { SAMPLE_FIELDS, sampleArticles } from '../../_data/sample-front-page';
import { useScene } from '../../_hooks/use-scene';
import { arrivalAt } from '../../_lib/arrival';
import { LabelledCard } from './labelled-card';
import { DayPicture, ListPicture } from './list-picture';
import { PagePicture } from './page-picture';

// All unread: the reader starts a new feed with its ten newest articles unread.
const ARTICLES = sampleArticles(['beans', 'soup', 'knife', 'rice']);
const COOKING = { id: 'cooking', name: 'Cooking', color: SAMPLE_FIELDS.Cooking };

export const ADDRESS = 'sundayskillet.blog';

// Found while the row is still held (row-catch.ts).
const TYPES_FROM = 200;
const PER_LETTER = 28;
const LOOKS_AT = TYPES_FROM + ADDRESS.length * PER_LETTER + 120;
const FOUND_AT = LOOKS_AT + 530;
const CUES = [0, ...Array.from(ADDRESS, (_, index) => TYPES_FROM + index * PER_LETTER), LOOKS_AT, FOUND_AT, FOUND_AT + 700];
const FOUND_STEP = CUES.length - 1;

interface AddFeedFrame {
    address: string;
    status: AddFeedStatus;
    isFound: boolean;
}

export function AddFeedPicture() {
    const id = useId();
    const { ref, step } = useScene<HTMLDivElement>(CUES);
    const { address, status, isFound } = addFeedFrame(step);

    return (
        <div ref={ref} className="landing-adding" data-scene={step === null ? undefined : 'adding'}>
            <div className="landing-adding-steps">
                <LabelledCard tag={{ label: 'Type it', icon: 'shortcuts', field: 'var(--color-field-sky)', tilt: -3, arrival: arrivalAt(step, 1) }} className="landing-step">
                    <AddFeedForm
                        titleId={`${id}-form`}
                        address={address}
                        onAddressChange={doNothing}
                        categoryId={COOKING.id}
                        destinations={[COOKING]}
                        onCategoryChange={doNothing}
                        newCategory={null}
                        status={status}
                        note={null}
                        onOpenFeed={null}
                        onSubmit={doNothing}
                        onStop={doNothing}
                        onCancel={doNothing}
                    />
                </LabelledCard>
                <LabelledCard tag={{ label: 'Found it', icon: 'mark-read', field: 'var(--color-field-leaf)', tilt: 2, arrival: arrivalAt(step, FOUND_STEP) }} arrival={arrivalAt(step, FOUND_STEP)} className="landing-step">
                    <div className="@container">
                        {/* A new one once it is found, so its sticker presses on then. */}
                        <AddedCard
                            key={String(isFound)}
                            titleId={`${id}-added`}
                            feedId="Sunday Skillet"
                            title="Sunday Skillet"
                            description="Weeknight cooking, taken slowly."
                            category={COOKING}
                            details={`${ARTICLES.length} articles`}
                            onStartReading={doNothing}
                            onAddAnother={doNothing}
                            onUndo={doNothing}
                            onDone={doNothing}
                        />
                    </div>
                </LabelledCard>
            </div>
            <LabelledCard from="wide" tag={{ label: 'Read it', icon: 'reading', field: 'var(--color-field-lilac)', tilt: 3 }}>
                <PagePicture sticker={<FeedSticker feedId="Sunday Skillet" title="Sunday Skillet" size="header" />} name="Sunday Skillet" unread={ARTICLES.length} total={ARTICLES.length}>
                    <DayPicture field={COOKING.color} unread={ARTICLES.length}>
                        <ListPicture articles={ARTICLES} unread={ARTICLES.length} byline="none" />
                    </DayPicture>
                </PagePicture>
            </LabelledCard>
        </div>
    );
}

// What the form and the card show at a step: the first letter comes with the step after the start's.
export function addFeedFrame(step: number | null): AddFeedFrame {
    const letters = step === null ? ADDRESS.length : Math.max(0, step - 1);

    return {
        address: ADDRESS.slice(0, letters),
        status: letters === ADDRESS.length + 1 ? 'searching' : 'idle',
        isFound: step === null || letters > ADDRESS.length + 1,
    };
}

// The picture is inert, so its buttons can't be pressed.
function doNothing() {}
