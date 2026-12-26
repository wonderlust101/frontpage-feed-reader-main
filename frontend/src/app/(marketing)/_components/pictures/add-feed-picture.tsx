'use client';

// Row 6: the shipped Add a Feed form with an address in it, the card that answers, and on wide screens the feed's page.

import { useId, type ReactNode } from 'react';
import { AddFeedForm } from '@/features/subscriptions/components/add-feed-form';
import { AddedCard } from '@/features/subscriptions/components/added-card';
import { SAMPLE_FIELDS } from '../../_data/sample-front-page';
import { LabelledCard } from './labelled-card';

const COOKING = { id: 'cooking', name: 'Cooking', color: SAMPLE_FIELDS.Cooking };

export default function AddFeedPicture({ feedPage }: { feedPage: ReactNode }) {
    const id = useId();

    return (
        <div className="landing-adding">
            <div className="landing-adding-steps">
                <LabelledCard tag={{ label: 'Type it', icon: 'shortcuts', field: 'var(--color-field-sky)', tilt: -3 }} className="landing-step">
                    <AddFeedForm
                        titleId={`${id}-form`}
                        address="slowkitchen.blog"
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
                            feedId="Slow Kitchen"
                            title="Slow Kitchen"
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
                {feedPage}
            </LabelledCard>
        </div>
    );
}

// The picture is inert, so its buttons can't be pressed.
function doNothing() {}
