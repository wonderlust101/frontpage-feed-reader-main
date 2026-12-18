// Settings' answer to a change that saves at once: the words go to the shell's polite live region, and the Saved pill
// shows for 2s (each change starts the 2s again). While this browser refuses to save, it says "Not saved." instead.

import { useEffect, useRef, useState } from 'react';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import { isStorageBlockedNow, useStorageBlocked } from '@/lib/preferences/html-preference';

export interface SavedFeedback {
    // `message` names the change ("Size: 125%."); the hook adds whether it was saved.
    say: (message: string) => void;
    isShown: boolean;
    isBlocked: boolean;
}

const SHOWN_MS = 2000;

export function useSavedFeedback(): SavedFeedback {
    const { announce } = useFeedbackActions();
    const isBlocked = useStorageBlocked();
    const [isShown, setIsShown] = useState(false);
    const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

    useEffect(() => () => clearTimeout(timer.current), []);

    function say(message: string) {
        announce(`${message} ${isStorageBlockedNow() ? 'Not saved.' : 'Saved.'}`);
        clearTimeout(timer.current);
        setIsShown(true);
        timer.current = setTimeout(() => setIsShown(false), SHOWN_MS);
    }

    return { say, isShown: isShown && !isBlocked, isBlocked };
}
