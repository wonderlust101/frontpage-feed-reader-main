// The Saved slot after a settings page's live line: both pills always in one cell, so nothing moves when either shows.
// Its words are said by useSavedFeedback through the shell's live region; the pills are only seen.

import { StatusPill } from '@/components/ui/status-pill';
import type { SavedFeedback } from '../_hooks/use-saved-feedback';

export function SavedStatus({ isShown, isBlocked }: Pick<SavedFeedback, 'isShown' | 'isBlocked'>) {
    return (
        <span className="inline-grid">
            <StatusPill icon="mark-read" disc="var(--color-field-lemon)" className={`saved-pill col-start-1 row-start-1 justify-self-start transition-opacity duration-200 ${isShown ? 'opacity-100' : 'opacity-0'}`}>
                Saved
            </StatusPill>
            <StatusPill className={`col-start-1 row-start-1 justify-self-start ${isBlocked ? '' : 'invisible'}`}>Not saved</StatusPill>
        </span>
    );
}
