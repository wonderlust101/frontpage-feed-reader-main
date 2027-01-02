// One group of the search's results, and what leads each: an icon, a feed's tile, a category's dot or an initial.

import { FeedTile } from '@/components/ui/feed-tile';
import { Icon } from '@/components/ui/icon';
import { FieldDot } from '../nav-row';
import { MarkedText } from './marked-text';
import type { ResultGroup, ResultOption } from './search-results';

interface ResultListProps {
    group: ResultGroup;
    listId: string;
    query: string;
    activeIndex: number;
    onOpen: (option: ResultOption) => void;
    onActivate: (index: number) => void;
}

// Focus stays in the field, so the highlighted result draws the two-tone ring inside its edge, as the reader's bars do.
const ACTIVE_RESULT =
    'bg-ground-2 outline-2 -outline-offset-[5px] outline-(--color-focus) shadow-[inset_0_0_0_5px_var(--color-focus-halo)] forced-colors:-outline-offset-2 forced-colors:outline-[Highlight]';

// The group's aria-label names it for screen readers; the visible label is for sighted readers.
export function ResultList({ group, listId, query, activeIndex, onOpen, onActivate }: ResultListProps) {
    return (
        <li role="presentation">
            <p aria-hidden="true" className="px-4 pt-2 pb-1 text-meta font-semibold text-muted">
                {group.label}
            </p>
            <ul role="group" aria-label={group.label}>
                {group.options.map((option) => (
                    <li
                        key={`${group.label}-${'href' in option ? option.href : 'action'}-${option.title}`}
                        id={`${listId}-${option.index}`}
                        role="option"
                        aria-selected={option.index === activeIndex}
                        onClick={() => onOpen(option)}
                        onMouseMove={() => onActivate(option.index)}
                        className={`flex cursor-pointer items-center gap-3 px-4 py-2.5 ${option.index === activeIndex ? ACTIVE_RESULT : ''}`}
                    >
                        <ResultLead lead={option.lead} />
                        <span className="min-w-0 flex-1">
                            <span dir="auto" title={option.title} className="block truncate text-left text-ui font-medium">
                                <MarkedText text={option.title} query={query} />
                            </span>
                            {option.detail && <span dir="auto" className="block truncate text-left text-meta text-muted">{option.detail}</span>}
                        </span>
                        {option.aside && <span className="flex-none text-meta text-muted">{option.aside}</span>}
                        {option.locked && <Icon name="locked" size="inline" className="flex-none text-ink-2" />}
                    </li>
                ))}
            </ul>
        </li>
    );
}

function ResultLead({ lead }: { lead: ResultOption['lead'] }) {
    const boxClasses = 'grid size-7 flex-none place-items-center rounded-tag';

    if ('icon' in lead) {
        return (
            <span aria-hidden="true" className={`${boxClasses} text-ink-2`}>
                <Icon name={lead.icon} />
            </span>
        );
    }

    // A feed: the tile its sidebar row leads with.
    if ('tile' in lead) {
        return (
            <span aria-hidden="true" className={boxClasses}>
                <FeedTile initial={lead.tile} color={lead.color} iconUrl={lead.iconUrl} size="md" />
            </span>
        );
    }

    if ('color' in lead) {
        return (
            <span aria-hidden="true" className={boxClasses}>
                <FieldDot color={lead.color} />
            </span>
        );
    }

    return (
        <span aria-hidden="true" className={`${boxClasses} bg-panel text-meta font-bold text-ink-2`}>
            {lead.initial}
        </span>
    );
}
