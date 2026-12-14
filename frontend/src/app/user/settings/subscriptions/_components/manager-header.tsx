// The page's head: its name with what the library holds, New category (its form opens under it) and the page's Add feed.

import type { CategoryColor } from '@frontpage/shared';
import type { RefObject } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { CreateCategoryForm } from '@/features/categories/components/new-category';
import { leastUsedField } from '@/features/categories/reader-categories';
import { AddFeedButton } from '../../../_components/add-feed';
import type { ReaderLibrary } from '../../../_hooks/use-reader-library';
import { categoryKey, focusLibraryRow } from '../_lib/focus-library-row';
import { plural } from '../_lib/manager-view';
import { useSettings, useSettingsStore } from '../_lib/settings-store';

// `headingRef`: the page's heading, where focus goes once the rows it was on are gone.
export function ManagerHeader({ headingRef, library }: { headingRef: RefObject<HTMLHeadingElement | null>; library: ReaderLibrary }) {
    const { categories, subscriptions } = library;
    const { actions } = useSettingsStore().getState();
    const { isCreating, createDraft } = useSettings(useShallow((state) => ({ isCreating: state.isCreating, createDraft: state.createDraft })));
    const allCategories = categories.state.categories;
    const feeds = subscriptions.state.subscriptions;

    async function create(name: string, color: CategoryColor | null) {
        const result = await categories.create(name, color);

        if ('href' in result) {
            actions.endCreate();
            actions.announce(`Created ${name}.`);
            focusLibraryRow(categoryKey(result.id));
        }

        return result;
    }

    return (
        <>
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <h1 ref={headingRef} tabIndex={-1} className="type-headline">
                        Subscriptions
                    </h1>
                    <p className="font-display text-title font-semibold text-muted">
                        {plural(feeds.length, 'feed', 'feeds')} · {plural(allCategories.length, 'category', 'categories')}
                    </p>
                </div>
                {/* Settings' sidebar has no Add feed, so the page's one primary is here, after New category as in a dialog's
                    button row. Phones stack the pair full width with the primary on top. */}
                <div className="flex gap-3 max-sm:w-full max-sm:flex-col">
                    <Button variant="secondary" aria-expanded={isCreating} onClick={() => actions.setCreating(!isCreating)} className="max-sm:order-last max-sm:justify-center">
                        <Icon name="add-feed" size="inline" />
                        New category
                    </Button>
                    <AddFeedButton className="max-sm:justify-center" />
                </div>
            </header>
            {isCreating && (
                <div className="max-w-md">
                    <CreateCategoryForm
                        suggestedField={leastUsedField(allCategories.map((category) => category.color))}
                        draft={createDraft}
                        onDraftChange={actions.setCreateDraft}
                        onCreate={create}
                        onCancel={() => {
                            actions.endCreate();
                        }}
                    />
                </div>
            )}
        </>
    );
}
