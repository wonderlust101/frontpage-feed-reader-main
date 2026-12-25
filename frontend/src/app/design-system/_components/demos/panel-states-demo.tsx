'use client';

// The signed-in category panel's three states side by side: loading, no categories yet, and a list that couldn't load.
// Try again here only pretends to wait.

import type { ReactNode } from 'react';
import { CategoryList } from '@/components/app-shell/category-list/category-list';
import { FailedMenuRows } from '@/components/feedback/failed-rows';
import { useTryAgain } from '@/components/feedback/hooks/use-try-again';
import { MenuLoadError } from '@/components/feedback/menu-load-error';
import { CategoriesEmpty } from '@/features/categories/components/categories-empty';
import { CategoryRowsSkeleton } from '@/features/categories/components/category-rows-skeleton';
import { NewCategoryButton } from '@/features/categories/components/new-category';

const THIS_SECTION = '#states';

const RETRY_DELAY_MS = 1200;

export function PanelStatesDemo() {
    const retry = useTryAgain(true);

    return (
        <div className="flex flex-wrap gap-4">
            <PanelPane label="Loading" currentHref={null} notice={<CategoryRowsSkeleton />} />
            <PanelPane label="No categories yet" currentHref={THIS_SECTION} notice={<CategoriesEmpty action={<NewCategoryButton variant="labelled" disabled />} />} />
            <PanelPane
                label="Couldn't load"
                currentHref={THIS_SECTION}
                notice={(
                    <MenuLoadError what="Your Categories" retry={retry.state} onTryAgain={() => retry.run(() => new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS)))}>
                        <FailedMenuRows className="mt-3.5" />
                    </MenuLoadError>
                )}
            />
        </div>
    );
}

function PanelPane({ label, currentHref, notice }: { label: string; currentHref: string | null; notice: ReactNode }) {
    return (
        <figure className="flex w-80 flex-col gap-2">
            <div className="min-h-80 rounded-panel border border-edge bg-panel px-2.5 pt-5 pb-5">
                <CategoryList
                    homeHref={THIS_SECTION}
                    categories={[]}
                    currentHref={currentHref}
                    heading="Feeds"
                    notice={notice}
                />
            </div>
            <figcaption className="text-meta text-muted">{label}</figcaption>
        </figure>
    );
}
