// Whether the touch tip on moving a row is due: never drawn by the server, then what the device remembers.

import { startTransition, useEffect, useState } from 'react';
import { isArrangeTipDue, subscribeArrangeTip } from '../_lib/arrange-tip';

export function useArrangeTip(): boolean {
    const [isDue, setIsDue] = useState(false);

    useEffect(() => {
        // Not useSyncExternalStore: it redraws the shell at once, which makes React take over the whole page in one long task.
        startTransition(() => setIsDue(isArrangeTipDue()));

        return subscribeArrangeTip(() => setIsDue(isArrangeTipDue()));
    }, []);

    return isDue;
}
