// Whether the reader is typing in a field, wherever on the page: nothing new starts meanwhile.

import { useSyncExternalStore } from 'react';
import { isTypingTarget } from '@/lib/typing-target';

export function useIsTyping(): boolean {
    return useSyncExternalStore(subscribeFocus, () => isTypingTarget(document.activeElement), () => false);
}

function subscribeFocus(onChange: () => void): () => void {
    document.addEventListener('focusin', onChange);
    document.addEventListener('focusout', onChange);

    return () => {
        document.removeEventListener('focusin', onChange);
        document.removeEventListener('focusout', onChange);
    };
}
