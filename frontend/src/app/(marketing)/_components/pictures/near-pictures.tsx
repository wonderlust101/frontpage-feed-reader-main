'use client';

// The six pictures, each its own script that waits until its row is near (when-near.tsx).

import { whenNear } from '../when-near';

export const CategoryPicture = whenNear(() => import('./category-picture'));
export const LayoutsPicture = whenNear(() => import('./layouts-picture'));
export const ReadingPicture = whenNear(() => import('./reading-picture'));
export const EyesPicture = whenNear(() => import('./eyes-picture'));
export const KeyboardPicture = whenNear(() => import('./keyboard-picture'));
export const AddFeedPicture = whenNear(() => import('./add-feed-picture'));
