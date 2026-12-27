'use client';

// The six pictures, whose script waits until one is near (when-near.tsx). One script, not six: they are made of the same
// parts, and six would each carry a copy.

import { whenNear } from '../when-near';

const load = () => import('./all-pictures');

export const CategoryPicture = whenNear(async () => (await load()).CategoryPicture);
// The one with something to use in it.
export const LayoutsPicture = whenNear(async () => (await load()).LayoutsPicture, { wakesOnTab: true });
export const ReadingPicture = whenNear(async () => (await load()).ReadingPicture);
export const EyesPicture = whenNear(async () => (await load()).EyesPicture);
export const KeyboardPicture = whenNear(async () => (await load()).KeyboardPicture);
export const AddFeedPicture = whenNear(async () => (await load()).AddFeedPicture);
