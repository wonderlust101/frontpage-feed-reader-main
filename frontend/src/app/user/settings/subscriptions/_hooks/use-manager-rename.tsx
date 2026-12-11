// Settings' rename: a category's name or a feed's own title, in a field that takes the row's name's place. A refused
// one comes back to the field (useRefusedRename).

import { MAX_CATEGORY_NAME_LENGTH, MAX_CUSTOM_TITLE_LENGTH } from '@frontpage/shared';
import type { ReactNode } from 'react';
import { useShallow } from 'zustand/react/shallow';
import type { ReaderLibrary } from '../../../_hooks/use-reader-library';
import { useRefusedRename } from '../../../_hooks/use-refused-rename';
import { InlineRename } from '../../../_components/inline-rename';
import { categoryKey, feedKey, focusLibraryRow } from '../_lib/focus-library-row';
import { isSettingsBusy, useSettings, useSettingsStore } from '../_lib/settings-store';

export function useManagerRename(library: ReaderLibrary): { renameForm: (key: string) => ReactNode } {
    const { categories, subscriptions } = library;
    const settings = useSettingsStore();
    const { actions } = settings.getState();
    const { renaming, refused } = useSettings(useShallow((state) => ({ renaming: state.renaming, refused: state.refused })));
    const refuse = useRefusedRename(() => isSettingsBusy(settings.getState()));
    const allCategories = categories.state.categories;
    const feeds = subscriptions.state.subscriptions;

    function renameForm(key: string) {
        if (renaming !== key)
            return null;

        const category = allCategories.find((entry) => categoryKey(entry.id) === key);
        const feed = feeds.find((entry) => feedKey(entry.id) === key);

        const retry = refused?.key === key ? { draft: refused.draft, initialError: refused.error } : {};

        // A name the server would refuse stays in the field; any other closes it and shows at once.
        if (category) {
            return (
                <InlineRename
                    label={`Rename ${category.name}`}
                    initial={category.name}
                    {...retry}
                    maxLength={MAX_CATEGORY_NAME_LENGTH}
                    onSave={async (name) => {
                        const problem = categories.checkName(name, category.id);

                        if (problem)
                            return problem.message;

                        actions.announce(`Renamed to ${name.trim()}.`);
                        void categories.rename(category, name.trim()).then((refusal) => refusal && refuseRename(key, name, refusal.message, category.name));

                        return undefined;
                    }}
                    onDone={() => endRename(key)}
                />
            );
        }

        if (feed) {
            return (
                <InlineRename
                    label={`Rename ${feed.title}`}
                    initial={feed.title}
                    {...retry}
                    placeholder={feed.feedTitle}
                    maxLength={MAX_CUSTOM_TITLE_LENGTH}
                    onSave={async (title) => {
                        const problem = subscriptions.checkTitle(feed, title);

                        if (problem)
                            return problem;

                        actions.announce(`Renamed to ${title.trim() || feed.feedTitle}.`);
                        void subscriptions.rename(feed, title).then((refusal) => refusal && refuseRename(key, title, refusal, feed.title));

                        return undefined;
                    }}
                    onDone={() => endRename(key)}
                />
            );
        }

        return null;
    }

    // The form goes, so focus returns to its row.
    function endRename(key: string) {
        actions.endRename();
        focusLibraryRow(key);
    }

    // Its field reopens with what was typed and why, or a toast offers to.
    function refuseRename(key: string, typed: string, error: string, oldName: string) {
        refuse(oldName, error, () => reopenRename(key, typed, error));
    }

    // A feed in a folded group unfolds it first, so the field is on screen.
    function reopenRename(key: string, draft: string, error: string) {
        const feed = feeds.find((entry) => feedKey(entry.id) === key);
        const groupKey = feed?.categoryId ? categoryKey(feed.categoryId) : 'uncategorized';

        if (feed)
            actions.expandGroup(groupKey);

        actions.reopenRename({ key, draft, error });
    }

    return { renameForm };
}
