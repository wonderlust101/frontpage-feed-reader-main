// The welcome's tile photos, one for each category (public/welcome; credits in docs/photo-credits.md). `position` keeps what a photo is about in
// sight when a tile cuts its sides off.

import { MOODS } from '@frontpage/shared/catalogue';

export type CategoryId = (typeof MOODS)[number]['categories'][number];

interface Photo {
    src: string;
    srcSet: string;
    position: string;
}

const POSITIONS: Record<CategoryId, string> = {
    'food-cooking': '60% 50%',
    'health-wellness': '50% 60%',
    science: '40% 50%',
    culture: '35% 45%',
    design: '50% 50%',
    travel: '50% 40%',
    environment: '50% 50%',
    gaming: '45% 50%',
    sports: '60% 50%',
    entertainment: '50% 50%',
    'world-news': '50% 30%',
    business: '50% 50%',
    finance: '50% 50%',
    programming: '30% 50%',
    'artificial-intelligence': '60% 40%',
    technology: '50% 60%',
};

// How wide the whole photo is drawn: more than its tile, which cuts its sides off. Phones take the small copy.
export const PHOTO_SIZES = '(width < 30rem) 9rem, (width < 100rem) 18rem, 32rem';

// The two cropped ones (gaming, technology) are given the width they had whole, as the sizes above are.
export function photoOf(categoryId: CategoryId): Photo {
    const src = `/welcome/${categoryId}.webp`;

    return { src, srcSet: `/welcome/small/${categoryId}.webp 480w, ${src} ${categoryId === 'culture' ? 600 : 960}w`, position: POSITIONS[categoryId] };
}
