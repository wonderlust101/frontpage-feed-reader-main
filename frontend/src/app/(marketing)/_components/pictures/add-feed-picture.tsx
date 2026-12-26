// Row 6: the shipped Add a Feed form with an address in it, the card that answers, and on wide screens the feed's page.

import { useId } from 'react';
import { FeedSticker } from '@/components/ui/feed-sticker';
import { AddFeedForm } from '@/features/subscriptions/components/add-feed-form';
import { AddedCard } from '@/features/subscriptions/components/added-card';
import { SAMPLE_FIELDS, sampleArticles } from '../../_data/sample-front-page';
import { LabelledCard } from './labelled-card';
import { DayPicture, ListPicture } from './list-picture';
import { PagePicture } from './page-picture';

const ARTICLES = sampleArticles(['stock', 'pan', 'beans', 'soup', 'knife', 'rice']);
const UNREAD = 3;
const COOKING = { id: 'cooking', name: 'Cooking', color: SAMPLE_FIELDS.Cooking };

export default function AddFeedPicture() {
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
                            details="48 articles · latest today"
                            onStartReading={doNothing}
                            onAddAnother={doNothing}
                            onUndo={doNothing}
                            onDone={doNothing}
                        />
                    </div>
                </LabelledCard>
            </div>
            <LabelledCard from="wide" tag={{ label: 'Read it', icon: 'reading', field: 'var(--color-field-lilac)', tilt: 3 }}>
                <PagePicture sticker={<FeedSticker feedId="Sunday Skillet" title="Sunday Skillet" size="header" />} name="Sunday Skillet" unread={UNREAD} total={48}>
                    <DayPicture field={COOKING.color} unread={UNREAD}>
                        <ListPicture articles={ARTICLES} unread={UNREAD} byline="none" />
                    </DayPicture>
                </PagePicture>
            </LabelledCard>
        </div>
    );
}

// The picture is inert, so its buttons can't be pressed.
function doNothing() {}
