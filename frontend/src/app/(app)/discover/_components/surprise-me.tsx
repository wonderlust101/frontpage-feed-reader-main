'use client';

// Goes to a category by chance, never the one being read.

import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { useDiscoverStore } from '@/features/discover/discover-store';
import { categoryPanels, jumpToCategory } from '../_lib/jump-to-category';

export function SurpriseMe({ className = '' }: { className?: string }) {
    const store = useDiscoverStore();

    function surprise() {
        const { current } = store.getState();
        const others = categoryPanels().filter((panel) => !current.includes(panel.id));
        const goal = others[Math.floor(Math.random() * others.length)];

        if (goal)
            jumpToCategory(store, goal.id);
    }

    return (
        <Button variant="secondary" onClick={surprise} className={className}>
            <Icon name="shuffle" />
            Surprise Me
        </Button>
    );
}
