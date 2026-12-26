// Whether a moment still waits for its element to be half in view. It stops watching then, so the moment plays only once;
// on the server nothing waits, so without a script it is simply there.

import { useEffect, useRef, useState } from 'react';

export function useSeenOnce<T extends Element>() {
    const ref = useRef<T>(null);
    const [isWaiting, setIsWaiting] = useState(false);

    useEffect(() => {
        const element = ref.current;

        if (!element)
            return;

        const observer = new IntersectionObserver(
            (entries) => {
                if (!entries.some((entry) => entry.isIntersecting))
                    return;

                setIsWaiting(false);
                observer.disconnect();
            },
            { threshold: 0.5 },
        );

        setIsWaiting(true);
        observer.observe(element);

        return () => observer.disconnect();
    }, []);

    return { ref, isWaiting };
}
