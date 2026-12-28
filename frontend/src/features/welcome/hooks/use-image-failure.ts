// Whether a picture failed to load, so what stands in for it can show. It can fail before React is there to hear it.

import { useState } from 'react';

export function useImageFailure() {
    const [hasFailed, setHasFailed] = useState(false);

    return {
        hasFailed,
        ref: (image: HTMLImageElement | null) => {
            if (image?.complete && image.naturalWidth === 0)
                setHasFailed(true);
        },
        onError: () => setHasFailed(true),
    };
}
