// The page's end: what a reset would change, as now → default tags, and the button. Reset needs no confirm: it shows the
// app's toast with Undo, which puts every setting back as it was, Motion included.

import { useId } from 'react';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import { Button } from '@/components/ui/button';
import { READING_DEFAULTS, resetTags, type ReadingValues } from '@/features/preferences/reading-settings';

interface ResetRowProps {
    values: ReadingValues;
    setAll: (values: ReadingValues) => void;
    isBlocked: boolean;
}

const NAMES = new Intl.ListFormat('en', { type: 'conjunction' });

export function ResetRow({ values, setAll, isBlocked }: ResetRowProps) {
    const headingId = useId();
    const { show } = useFeedbackActions();
    const tags = resetTags(values);
    const count = tags.length;

    function reset() {
        if (count === 0)
            return;

        // Undo puts back the whole set as it was, so a change made while the toast shows is undone too.
        const before = values;

        setAll(READING_DEFAULTS);
        show({ tone: 'done', lead: 'Reset.', message: `${NAMES.format(tags.map((tag) => tag.name))} back to default.`, onUndo: () => setAll(before) });
    }

    return (
        <section aria-labelledby={headingId} className="mt-6 rule-t pt-4.5 text-ui">
            <h2 id={headingId} className="font-bold">
                Reset will change
            </h2>
            {count > 0 && (
                <ul className="mt-2 mb-3.5 flex flex-wrap gap-1.5">
                    {tags.map((tag) => (
                        <li key={tag.name} className="rounded-tag border-(length:--rule-width) border-rule bg-ground-2 px-2 py-0.5 text-meta">
                            <b className="font-bold">{tag.name}:</b> {tag.change}
                        </li>
                    ))}
                </ul>
            )}
            {/* aria-disabled, not disabled: focus stays on the button once it has reset everything. */}
            <Button
                variant="secondary"
                size="grow"
                aria-disabled={count === 0 || undefined}
                onClick={reset}
                className={`text-start font-bold aria-disabled:cursor-not-allowed aria-disabled:text-ink-2 ${count === 0 ? 'mt-2' : ''}`}
            >
                {count === 0 ? "You're on the default settings" : `Reset ${count} changed ${count === 1 ? 'setting' : 'settings'}`}
            </Button>
            <p className="mt-2 text-meta text-ink-2">
                {isBlocked ? "Only in this tab, since this browser isn't saving." : 'Only on this device.'} Undo stays for 10 seconds, and waits while you point at it
                or focus it.
            </p>
        </section>
    );
}
