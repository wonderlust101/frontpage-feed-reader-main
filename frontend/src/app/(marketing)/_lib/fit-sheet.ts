// The sample sheet's size on wide screens: as large as the width allows, then as many stories as the height has room for.

export interface SheetFit {
    scale: number;
    stories: number;
}

// Up to here the sheets sit in a row a finger swipes (landing.css), and nothing is fitted.
const PHONE_WIDTH = 760;
// The width at which the sheet starts to grow, and the most it does.
const FULL_SIZE_WIDTH = 1850;
const MOST_SCALE = 1.36;
const MOST_STORIES = 6;
const LEAST_STORIES = 2;

export function fitSheet(width: number, fits: (scale: number, stories: number) => boolean): SheetFit {
    if (width <= PHONE_WIDTH)
        return { scale: 1, stories: LEAST_STORIES };

    const largest = Math.min(MOST_SCALE, Math.max(1, width / FULL_SIZE_WIDTH));

    for (const scale of [largest, 1 + (largest - 1) / 2, 1]) {
        for (let stories = MOST_STORIES; stories > LEAST_STORIES; stories -= 1) {
            if (fits(scale, stories))
                return { scale, stories };
        }
    }

    return { scale: fits(largest, LEAST_STORIES) ? largest : 1, stories: LEAST_STORIES };
}
