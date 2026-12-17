// True once the element has been at least half in view; it stops watching then, so a moment plays only once.

import { useEffect, useRef, useState } from 'react';

export function useSeenOnce<T extends Element>() {
    const ref = useRef<T>(null);
    const [seen, setSeen] = useState(false);

    useEffect(() => {
        const element = ref.current;

        if (!element)
            return;

        const observer = new IntersectionObserver(
            (entries) => {
                if (!entries.some((entry) => entry.isIntersecting))
                    return;

                setSeen(true);
                observer.disconnect();
            },
            { threshold: 0.5 },
        );

        observer.observe(element);

        return () => observer.disconnect();
    }, []);

    return { ref, seen };
}
