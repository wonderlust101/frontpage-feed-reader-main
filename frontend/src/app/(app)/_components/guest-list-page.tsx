'use client';

// A guest's list page, in the shared frame. Its ⋯ holds only what a guest can do (Change color on a category page, the
// Layout group) and a note on what an account adds; the list ends with the account offer.

import Link from 'next/link';
import { useId } from 'react';
import { RowActions, type RowAction } from '@/components/ui/row-actions';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import { AccountOffer } from '@/features/auth/components/account-offer';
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

    // Its link is a menu item, so the arrows reach it, and closes the menu as the others do; the note before it is the
    // link's description, and the <p> stays out of the menu's structure. Its width is the menu's.
    function accountNote(close: () => void) {
        return (
            <p role="none" className="mt-1 w-0 min-w-full border-t-[1.5px] border-rule-soft px-3 pt-3 pb-2 text-meta text-ink-2">
                <span id={`${id}-note`}>Rename, pin and make your own categories with an account.</span>{' '}
                <Link role="menuitem" href="/sign-up" onClick={close} aria-describedby={`${id}-note`} className="font-semibold text-ink underline decoration-1 underline-offset-4 hover:decoration-2">
                    Create an account
                </Link>
            </p>
        );
    }

    // Never offers Rename, so the header's onRename is never called.
    function menu({ title, extraGroups }: HeaderMenu) {
        const main: RowAction[] = [];

        if (category)
            main.push(colorPanelAction({ name: title, fieldId: (fields[category.id] ?? NO_FIELD).id }, id, (chosen) => choose(category.id, chosen), announce));

        const groups = [main, ...extraGroups].filter((group) => group.length > 0);

        return groups.length > 0 && <RowActions label={`Actions for ${title}`} sheetTitle={title} groups={groups} footer={accountNote} />;
    }

    return <ListFrame {...props} menu={menu} end={<AccountOffer className="mx-auto mt-11 max-w-xl" />} />;
}
