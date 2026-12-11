// A refused rename, for the sidebar, Settings and a list page's title: its field reopens with what was typed and why. When the reader
// is busy with another form or dialog by then, that would take it from them: a toast says so, and Try again reopens it.

import { useFeedbackActions } from '@/components/feedback/feedback-store';
import { isBusyElsewhere } from '../_lib/reveal-row';

// `isBusy`: whether the screen's own form or dialog is open. Returns `refuse(oldName, reason, reopen)`.
export function useRefusedRename(isBusy: () => boolean) {
    const feedback = useFeedbackActions();

    return (oldName: string, reason: string, reopen: () => void) => {
        if (!isBusy() && !isBusyElsewhere()) {
            reopen();

            return;
        }

        feedback.show({
            tone: 'error',
            lead: 'Not renamed.',
            message: `${oldName} keeps its name. ${reason}`,
            onRetry: () => {
                feedback.close();
                reopen();
            },
        });
    };
}
