'use client';

// The Categories view, laid out like the Feeds table so the two read as one page: each category, how many feeds it holds
// (a link to the Feeds view filtered to it) and how many are unread. On a phone the counts fold under the name.

import type { Route } from 'next';
import Link from 'next/link';
import { SelectCheckbox } from '@/components/ui/select-checkbox';
import type { ReaderCategory } from '@/features/categories/reader-categories';
import { plural } from '../../_lib/plural';
import { type CategoryRow, type ManagerQuery, type ManagerSort } from '../_lib/manager-view';
import { useSettings, useSettingsActions } from '../_lib/settings-store';
import { useRowTap } from '../_hooks/use-row-tap';
import { CategoryLabel, ROW_HOVER, SELECTED_ROW, SELECTION_CELL, SortHeader, type RowKit } from './row-kit';
import { ROW_KEYS_HINT_ID, useRowKeys } from '../_hooks/use-row-keys';
import { categoryKey } from '../_lib/focus-library-row';

interface CategoriesTableProps {
    rows: CategoryRow[];
    query: ManagerQuery;
    onSort: (sort: ManagerSort) => void;
    kit: RowKit;
    // Where a category's feed count leads: the Feeds view, filtered to it.
    feedsHref: (categoryId: string) => Route;
    selectAll: { checked: boolean; mixed: boolean; onToggle: () => void };
}

export function CategoriesTable({ rows, query, onSort, kit, feedsHref, selectAll }: CategoriesTableProps) {
    const listRef = useRowKeys<HTMLTableElement>();
    const selected = useSettings((state) => state.selected);
    const rowTap = useRowTap();
    const { toggle } = useSettingsActions();

    function feedCount(category: ReaderCategory, count: number) {
        const text = plural(count, 'feed', 'feeds');

        if (count === 0)
            return <span className="text-muted tabular-nums">{text}</span>;

        return (
            <Link href={feedsHref(category.id)} className="font-semibold tabular-nums underline decoration-1 underline-offset-4 hover:decoration-2">
                {text}
                <span className="sr-only"> in {category.name}</span>
            </Link>
        );
    }

    return (
        <table ref={listRef} aria-describedby={ROW_KEYS_HINT_ID} className="w-full border-collapse">
            <caption className="sr-only">Categories</caption>
            <thead>
                <tr className="rule-b">
                    <th scope="col" className={`w-10 py-2 pl-2 text-left align-bottom ${SELECTION_CELL}`}>
                        <span className="flex min-h-9 items-center">
                            <SelectCheckbox label="Select every category shown" data-select-all checked={selectAll.checked} mixed={selectAll.mixed} onChange={selectAll.onToggle} />
                        </span>
                    </th>
                    <SortHeader label="Category" sort="name" current={query} onSort={onSort} />
                    <SortHeader label="Feeds" sort="feeds" current={query} onSort={onSort} className="w-32 max-md:hidden" />
                    <SortHeader label="Unread" sort="unread" current={query} onSort={onSort} className="w-32 max-md:hidden" />
                    <th scope="col" className="w-12">
                        <span className="sr-only">Actions</span>
                    </th>
                </tr>
            </thead>
            <tbody>
                {rows.map(({ category, feedCount: count }) => {
                    const key = categoryKey(category.id);
                    const isSelected = selected.has(key);
                    const onTap = rowTap(key);

                    return (
                        <tr key={category.id} data-row-key={key} onClick={onTap} className={`border-b border-rule-soft ${isSelected ? SELECTED_ROW : ROW_HOVER} ${onTap ? 'cursor-pointer' : ''}`}>
                            <td className={`py-2.5 pl-2 align-top ${SELECTION_CELL}`}>
                                <SelectCheckbox label={`Select ${category.name}`} checked={isSelected} onChange={() => toggle(key)} className="mt-0.5" />
                            </td>
                            <td className="py-2.5 pr-3 align-top font-semibold">
                                {kit.renameForm(key) ?? (
                                    <>
                                        <CategoryLabel name={category.name} color={kit.fieldColor(category.id)} isPinned={category.pinPosition !== null} />
                                        <span className="mt-0.5 flex gap-3 pl-5.5 text-meta font-normal md:hidden">
                                            {feedCount(category, count)}
                                            <span className="text-muted">{category.unread.toLocaleString('en')} unread</span>
                                        </span>
                                    </>
                                )}
                            </td>
                            <td className="py-2.5 pr-3 align-top max-md:hidden">{feedCount(category, count)}</td>
                            <td className="py-2.5 pr-3 align-top text-muted tabular-nums max-md:hidden">{category.unread.toLocaleString('en')} unread</td>
                            <td className="py-0 pr-1 text-right align-top lg:py-1.5 pointer-coarse:py-0">{kit.categoryMenu(category)}</td>
                        </tr>
                    );
                })}
            </tbody>
        </table>
    );
}
