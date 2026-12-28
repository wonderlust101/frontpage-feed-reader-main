'use client';

// Stands in for the front page while it loads: nothing, except right after Follow. React keeps the page before on the screen
// while even a stand-in has to wait, so the welcome gives way to a whole page and not to an empty one.

import { use } from 'react';
import { welcomeHold } from '@/features/welcome/front-page-opening';

export function WelcomeHold() {
    const hold = welcomeHold();

    if (hold)
        use(hold);

    return null;
}
