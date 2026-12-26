// True while the element has scrolled out of sight over the top of the screen, or under the bar there.

import { useEffect, useState } from 'react';
import { barHeight } from '../_lib/bar-height';

export function usePassed(selector: string): boolean {
    const [isPassed, setIsPassed] = useState(false);

    useEffect(() => {
        const element = document.querySelector(selector);

        if (!element)
            return;

        const observer = new IntersectionObserver(
            (entries) => {
                const latest = entries.at(-1);

                if (latest)
                    setIsPassed(!latest.isIntersecting && latest.boundingClientRect.top < 0);
            },
            { rootMargin: `-${barHeight()}px 0px 0px` },
        );

        observer.observe(element);

        return () => observer.disconnect();
    }, [selector]);

    return isPassed;
}
