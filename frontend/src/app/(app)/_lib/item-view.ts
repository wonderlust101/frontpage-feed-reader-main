// What every layout's article view takes: the same plain props (memo holds on the minute tick), so a layout change
// draws the same items again.

import type { ItemSummary } from '@frontpage/shared';
import type { ItemScope } from '@/features/items/items-query';

export interface ItemViewProps {
    item: ItemSummary;
    scope: ItemScope;
    timeLabel: string;
    dateTime: string;
    fullTime: string;
    isNew: boolean;
    // Cards only: 'band' on a text feed's own page (its flag, read once).
    variant: 'picture' | 'band';
    // The first visible picture, fetched at once ahead of the rest (Media and Cards).
    priority: boolean;
}
