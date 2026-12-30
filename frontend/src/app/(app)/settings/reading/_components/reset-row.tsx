// The settings' foot: how many settings differ from the defaults, and Reset to defaults. Reset needs no confirm: it shows
// the app's toast with Undo, which puts every setting back as it was, Motion included, and says so.

import { useId, useRef } from 'react';
import { isFocusInToast, useFeedbackActions } from '@/components/feedback/feedback-store';
import { UNDO_WINDOW_MS } from '@/components/feedback/toast-queue';
import { Button } from '@/components/ui/button';
import { READING_SETTINGS } from '@/features/preferences/reader-preferences';
import { changedSettings, READING_DEFAULTS, type ReadingValues } from '@/features/preferences/reading-settings';

interface ResetRowProps {
    values: ReadingValues;
    setAll: (values: ReadingValues) => void;
}

const NAMES = new Intl.ListFormat('en', { type: 'conjunction' });
const RESET_GROUP = 'reading-reset';

export function ResetRow({ values, setAll }: ResetRowProps) {
    const headingId = useId();
    const buttonRef = useRef<HTMLButtonElement>(null);
    const { show, withdraw, announce } = useFeedbackActions();
    const changed = changedSettings(values);
    const count = changed.length;

    function reset() {
        if (count === 0)
            return;

        // Undo puts back the whole set as it was, so a change made while the toast shows is undone too.
        const before = values;
        const names = NAMES.format(changed.map((key) => READING_SETTINGS[key].fullName));

        // Undo takes its toast away, so a screen reader hears what it did, and focus in the toast goes back to Reset.
        function undo() {
            const shouldFocus = isFocusInToast();

            withdraw(RESET_GROUP);
            setAll(before);
            announce(`Put back: ${names}.`);

            if (shouldFocus)
                buttonRef.current?.focus();
        }

        setAll(READING_DEFAULTS);
        show({ tone: 'done', lead: 'Reset', message: `${names} back to default.`, group: RESET_GROUP, windowMs: UNDO_WINDOW_MS, onUndo: undo });
    }

    return (
        <section aria-labelledby={headingId} className="mt-10 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rule-t pt-6">
            <h2 id={headingId} className="sr-only">
                Reset
            </h2>
            <p className="text-ui text-ink-2">
                {count === 0 ? 'Everything’s set to default.' : `You’ve changed ${count} ${count === 1 ? 'setting' : 'settings'}.`}
            </p>
            {/* aria-disabled, not disabled: focus stays on the button once it has reset everything. */}
            <Button ref={buttonRef} variant="secondary" aria-disabled={count === 0 || undefined} onClick={reset} className="aria-disabled:cursor-not-allowed aria-disabled:text-ink-2">
                Reset to Defaults
            </Button>
        </section>
    );
}
