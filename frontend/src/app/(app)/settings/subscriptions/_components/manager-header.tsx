// The page's head, echoing its tile on the Settings home: the chip, the name, what the library holds and a status line that
// is always there, so nothing moves when feeds start failing; then New category (its form opens under it) and Add feed.

import type { CategoryColor } from '@frontpage/shared';
import { useRef, type RefObject } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { CreateCategoryForm } from '@/features/categories/components/new-category';
import { leastUsedField } from '@/features/categories/reader-categories';
import { AddFeedButton } from '../../../_components/add-feed';
import type { ReaderLibrary } from '../../../_hooks/use-reader-library';
import { categoryKey, feedKey, focusLibraryRow } from '../_lib/focus-library-row';
import { librarySummary } from '../../_lib/library-summary';
import { plural } from '../../_lib/plural';
import { AttentionLink } from '../../_components/attention-link';
import { useSettings, useSettingsStore } from '../_lib/settings-store';

interface ManagerHeaderProps {
    // The page's heading, where focus goes once the rows it was on are gone.
    headingRef: RefObject<HTMLHeadingElement | null>;
    library: ReaderLibrary;
    // A list didn't load: the line says so, and Try Again below is the page's one primary.
    hasFailed?: boolean;
    // No feeds and no categories: the page's own words hold both buttons.
    isEmpty?: boolean;
}

export function ManagerHeader({ headingRef, library, hasFailed = false, isEmpty = false }: ManagerHeaderProps) {
    const { categories, subscriptions } = library;
    const settings = useSettingsStore();
    const { actions } = settings.getState();
    const { isCreating, createDraft } = useSettings(useShallow((state) => ({ isCreating: state.isCreating, createDraft: state.createDraft })));
    const createRef = useRef<HTMLButtonElement>(null);
    const allCategories = categories.state.categories;
    const isReady = categories.state.status === 'ready' && subscriptions.state.status === 'ready';
    const summary = librarySummary(subscriptions.state.subscriptions, allCategories);

    async function create(name: string, color: CategoryColor | null) {
        const { createTurn, moveAfterCreate, selected } = settings.getState();
        const moving = moveAfterCreate === 'ticked' ? subscriptions.state.subscriptions.filter((feed) => selected.has(feedKey(feed.id))) : moveAfterCreate;
        const result = await categories.create(name, color);

        if ('href' in result) {
            actions.announce(`Created ${name}.`);

            // Given up while it was made: the category is there, and nothing else moves.
            if (settings.getState().createTurn !== createTurn)
                return result;

            actions.endCreate();
            focusLibraryRow(categoryKey(result.id));

            // Move to › New category…: the feeds go into it now; the move says so itself, as any move does.
            if (moving && await subscriptions.move(moving, result.id))
                actions.dropGone(new Set(moving.map((feed) => feedKey(feed.id))));
        }

        return result;
    }

    // The form goes with the focus in it: back to the button that opened it, or the title where the page has other buttons.
    function cancelCreate() {
        actions.endCreate();
        requestAnimationFrame(() => (isEmpty ? headingRef : createRef).current?.focus());
    }

    return (
        <>
            <header className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-5 ${isEmpty ? 'border-b-[1.5px] border-rule pb-4' : ''} ${isEmpty && !isCreating ? '-mb-6' : ''}`}>
                <div className="flex min-w-0 grow items-start gap-3.5">
                    <span aria-hidden="true" className="mt-1 grid size-10 flex-none place-items-center rounded-control border-[1.5px] border-control-edge bg-ground-2 text-ink shadow-slab">
                        <Icon name="feed" />
                    </span>
                    <div className="min-w-0 grow">
                        <h1 ref={headingRef} tabIndex={-1} className="type-headline wrap-break-word hyphens-auto">
                            Subscriptions
                        </h1>
                        {/* Both lines keep their height while the lists load or fail. The status line adds nothing to the block's
                            width, so "5 feeds need attention" never wraps the header: from sm it runs on under the buttons,
                            which sit at the top; a phone, with the buttons on a line of their own, wraps it at large text
                            rather than pushing the page sideways. */}
                        <p data-counts-line className="mt-0.5 min-h-lh text-ui text-muted">
                            {hasFailed && (
                                <>
                                    <span aria-hidden="true">
                                        {subscriptions.state.status === 'error' ? '? feeds' : plural(summary.feeds, 'feed', 'feeds')} · {categories.state.status === 'error' ? '? categories' : plural(summary.categories, 'category', 'categories')}
                                    </span>
                                    <span className="sr-only">Couldn’t load</span>
                                </>
                            )}
                            {isReady && `${plural(summary.feeds, 'feed', 'feeds')} · ${plural(summary.categories, 'category', 'categories')}`}
                        </p>
                        <p data-status-line hidden={isEmpty} className={`min-h-lh w-0 min-w-full text-ui sm:whitespace-nowrap ${summary.attention.count > 0 ? '' : 'text-muted'}`}>
                            {/* With no feeds, nothing is updating: the line stays, empty. */}
                            {isReady &&
                                summary.feeds > 0 &&
                                (summary.attention.count > 0 ? <AttentionLink attention={summary.attention} /> : 'All feeds updating')}
                        </p>
                    </div>
                </div>
                {/* Settings' sidebar has no Add feed, so the page's one primary is here, after New category as in a dialog's
                    button row. On phones New category is its icon (a folder, so it isn't Add feed's plus) and Add feed takes
                    the rest of one row, so the list starts higher. */}
                <div hidden={isEmpty} className="flex flex-wrap gap-3 self-start max-sm:w-full">
                    <Button
                        ref={createRef}
                        variant="secondary"
                        aria-expanded={isCreating}
                        title="New Category"
                        onClick={() => actions.setCreating(!isCreating)}
                        className="max-sm:w-11 max-sm:flex-none max-sm:justify-center max-sm:px-0"
                    >
                        <Icon name="add-feed" size="inline" className="max-sm:hidden" />
                        <Icon name="folder-plus" className="sm:hidden" />
                        <span className="max-sm:sr-only">New Category</span>
                    </Button>
                    <AddFeedButton variant={hasFailed ? 'secondary' : 'primary'} className="max-sm:grow max-sm:justify-center max-sm:whitespace-nowrap" />
                </div>
            </header>
            {isCreating && (
                <div className="max-w-md">
                    <CreateCategoryForm
                        suggestedField={leastUsedField(allCategories.map((category) => category.color))}
                        draft={createDraft}
                        onDraftChange={actions.setCreateDraft}
                        onCreate={create}
                        onCancel={cancelCreate}
                    />
                </div>
            )}
        </>
    );
}
