// True while the element has scrolled out of sight.

import { useEffect, useRef, useState } from 'react';

export function usePassed<T extends Element>() {
    const ref = useRef<T>(null);
    const [isPassed, setIsPassed] = useState(false);

    useEffect(() => {
        const element = ref.current;

        if (!element)
            return;

        const observer = new IntersectionObserver((entries) => {
            const latest = entries.at(-1);

            if (latest)
                setIsPassed(!latest.isIntersecting);
        });

        observer.observe(element);

        return () => observer.disconnect();
    }, []);

    return { ref, isPassed };
}
