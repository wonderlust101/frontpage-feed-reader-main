'use client';

// A list page's title as a field, from Rename in its ⋯ menu: saved through the library's rename, as the sidebar and
// Settings save, so all three change together. A refused name comes back to the field (useRefusedRename).

import { MAX_CATEGORY_NAME_LENGTH, MAX_CUSTOM_TITLE_LENGTH } from '@frontpage/shared';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import type { ItemScope } from '@/features/items/items-query';
import { useRefusedRename } from '../_hooks/use-refused-rename';
import { useScreenLibrary } from '../_lib/shared-library';
import { isSidebarBusy, useSidebarStore } from '../_lib/sidebar-store';
import { InlineRename } from './inline-rename';

interface PageRenameProps {
    scope: ItemScope;
    title: string;
    // A refused name reopens the field with what was typed, and why.
    draft?: string;
    error?: string;
    footer: HTMLElement | null;
    onSaved: () => void;
    onCancel: () => void;
    onRefused: (draft: string, error: string) => void;
}

// A rename moves no focus through the library: the header places it.
const NO_FOCUS = { categories: () => {}, feeds: () => {}, home: () => {} };

export function PageRename({ scope, title, draft, error, footer, onSaved, onCancel, onRefused }: PageRenameProps) {
    const { categories, subscriptions } = useScreenLibrary(NO_FOCUS);
    const sidebar = useSidebarStore();
    const feedback = useFeedbackActions();
    const refuse = useRefusedRename(() => isSidebarBusy(sidebar.getState()));
    const category = scope.kind === 'category' ? categories.state.categories.find((entry) => entry.id === scope.id) : undefined;
    const feed = scope.kind === 'feed' ? subscriptions.state.subscriptions.find((entry) => entry.feedId === scope.id) : undefined;

    // A name the server would refuse stays in the field; any other closes it and shows at once.
    async function save(typed: string) {
        const name = typed.trim();

        if (category) {
            const problem = categories.checkName(name, category.id);

            if (problem)
                return problem.message;

            feedback.announce(`Renamed to ${name}.`);
            void categories.rename(category, name).then((refusal) => {
                if (refusal)
                    refuse(category.name, refusal.message, () => onRefused(typed, refusal.message));
            });

            return undefined;
        }

        if (!feed)
            return undefined;

        const problem = subscriptions.checkTitle(feed, name);

        if (problem)
            return problem;

        feedback.announce(name ? `Renamed to ${name}.` : 'Back to its own title.');
        void subscriptions.rename(feed, name).then((refusal) => refusal && refuse(feed.title, refusal, () => onRefused(typed, refusal)));

        return undefined;
    }

    return (
        <InlineRename
            label={`Rename ${title}`}
            initial={title}
            draft={draft}
            initialError={error}
            placeholder={feed?.feedTitle}
            maxLength={feed ? MAX_CUSTOM_TITLE_LENGTH : MAX_CATEGORY_NAME_LENGTH}
            className="type-headline min-h-11 min-w-0 flex-1"
            footer={footer}
            onSave={save}
            onDone={onSaved}
            onCancel={onCancel}
        />
    );
}
