// The segmented control: Settings' views and status filter, and a list page's layout. Each caller gives its on segment
// SEGMENT_ON and the others SEGMENT_OFF.

// No overflow clipping, so a segment's focus ring shows in full; the end segments round their own corners instead, and
// the focused one rises above its neighbours.
export const SEGMENTS = 'flex h-11 rounded-control border-[1.5px] border-control-edge';

// The group's edge sits inside its 44px; each segment's hit area reaches over it (before:), so a tap there still counts.
export const SEGMENT =
    'segment relative flex h-full items-center gap-2 px-2.5 text-ui font-semibold whitespace-nowrap not-first:border-l-[1.5px] not-first:border-control-edge first:rounded-l-[calc(var(--radius-control)-1.5px)] last:rounded-r-[calc(var(--radius-control)-1.5px)] focus-visible:z-10 min-[22.5rem]:px-3 sm:px-3.5 before:absolute before:inset-x-0 before:-inset-y-[1.5px]';

// The on segment is ringed in ink on a ground-2 fill, not filled with ink, so a setting doesn't outweigh the page's title.
export const SEGMENT_ON = 'bg-ground-2 text-ink shadow-[inset_0_0_0_2px_var(--color-ink)]';
export const SEGMENT_OFF = 'hover:bg-ground-2';
