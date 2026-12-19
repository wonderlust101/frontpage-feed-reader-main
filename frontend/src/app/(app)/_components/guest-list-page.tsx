'use client';

// A guest's list page, in the shared frame. Its ⋯ holds only what a guest can do: Change color on a category page (the
// device's own colour, as the sidebar's), then the Layout group.

import { useId } from 'react';
import { RowActions, type RowAction } from '@/components/ui/row-actions';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import { colorPanelAction } from '@/features/categories/components/category-row-menu';
import { NO_FIELD } from '@/features/categories/fields';
import { findGuestCategory } from '@/features/categories/guest-categories';
import { useGuestCategoryFields } from '@/features/categories/hooks/use-guest-category-fields';
import type { HeaderMenu } from './list-header';
import { ListFrame, type ListPageProps } from './list-frame';

export function GuestListPage(props: ListPageProps) {
    const { scope } = props;
    const id = useId();
    const { announce } = useFeedbackActions();
    const [fields, choose] = useGuestCategoryFields();
    const category = scope.kind === 'category' ? findGuestCategory(scope.id) : undefined;

    // Never offers Rename, so the header's onRename is never called.
    function menu({ title, extraGroups }: HeaderMenu) {
        const main: RowAction[] = [];

        if (category)
            main.push(colorPanelAction({ name: title, fieldId: (fields[category.id] ?? NO_FIELD).id }, id, (chosen) => choose(category.id, chosen), announce));

        const groups = [main, ...extraGroups].filter((group) => group.length > 0);

        return groups.length > 0 && <RowActions label={`Actions for ${title}`} sheetTitle={title} groups={groups} />;
    }

    return <ListFrame {...props} menu={menu} />;
}
