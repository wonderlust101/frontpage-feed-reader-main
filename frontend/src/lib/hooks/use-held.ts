// A message kept as it was while the work that may change it runs, so a quick failure never takes it away and brings it back.

import { useState } from 'react';

export function useHeld<T>(value: T, isBusy: boolean): T {
    const [held, setHeld] = useState(value);

    if (!isBusy && held !== value)
        setHeld(value);

    return isBusy ? held : value;
}
