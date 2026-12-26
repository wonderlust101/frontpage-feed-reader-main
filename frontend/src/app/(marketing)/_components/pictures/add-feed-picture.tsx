// Row 6: the shipped Add a Feed form with an address in it, the card that answers, and on wide screens the feed's page.

import { useId } from 'react';
import { FeedSticker } from '@/components/ui/feed-sticker';
import { AddFeedForm } from '@/features/subscriptions/components/add-feed-form';
import { AddedCard } from '@/features/subscriptions/components/added-card';
import { SAMPLE_FIELDS, sampleArticles } from '../../_data/sample-front-page';
import { LabelledCard } from './labelled-card';
import { DayPicture, ListPicture } from './list-picture';
import { PagePicture } from './page-picture';

// All unread: the reader starts a new feed with its ten newest articles unread.
const ARTICLES = sampleArticles(['stock', 'pan', 'beans', 'soup', 'knife', 'rice']);
const COOKING = { id: 'cooking', name: 'Cooking', color: SAMPLE_FIELDS.Cooking };

export function AddFeedPicture() {
    const id = useId();

    return (
        <div className="landing-adding">
            <div className="landing-adding-steps">
                <LabelledCard tag={{ label: 'Type it', icon: 'shortcuts', field: 'var(--color-field-sky)', tilt: -3 }} className="landing-step">
                    <AddFeedForm
                        titleId={`${id}-form`}
                        address="sundayskillet.blog"
                        onAddressChange={doNothing}
                        categoryId={COOKING.id}
                        destinations={[COOKING]}
                        onCategoryChange={doNothing}
                        newCategory={null}
                        status="idle"
                        note={null}
                        onOpenFeed={null}
                        onSubmit={doNothing}
                        onStop={doNothing}
                        onCancel={doNothing}
                    />
                </LabelledCard>
                <LabelledCard tag={{ label: 'Found it', icon: 'mark-read', field: 'var(--color-field-leaf)', tilt: 2 }} className="landing-step">
                    <div className="@container">
                        <AddedCard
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

// The picture is inert, so its buttons can't be pressed.
function doNothing() {}
