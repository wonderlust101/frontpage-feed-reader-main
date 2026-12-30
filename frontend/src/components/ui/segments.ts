// The segmented control: Settings' views and status filter, and a list page's layout. Each caller gives its on segment
// SEGMENT_ON and the others SEGMENT_OFF; every reading-settings choice wears SEGMENT_ON too, so the app has one on-state.

// No overflow clipping, so a segment's focus ring shows in full; the end segments round their own corners instead, and
// the focused one rises above its neighbours.
export const SEGMENTS = 'flex h-11 rounded-control border-[1.5px] border-control-edge';

// The group's edge sits inside its 44px; each segment's hit area reaches over it (before:), so a tap there still counts.
// The ends are found by type, so the layout switcher's sliding block (a span among the buttons) isn't taken for one.
export const SEGMENT =
    'segment relative flex h-full items-center gap-2 px-2.5 text-ui font-semibold whitespace-nowrap not-first-of-type:border-l-[1.5px] not-first-of-type:border-control-edge first-of-type:rounded-l-[calc(var(--radius-control)-1.5px)] last-of-type:rounded-r-[calc(var(--radius-control)-1.5px)] focus-visible:z-10 min-[22.5rem]:px-3 sm:px-3.5 before:absolute before:inset-x-0 before:-inset-y-[1.5px]';

// On means Lemon (Lemon Means Go). Its 2px inner ring is on-field ink in both themes, since it sits on Lemon, and is the
// cue that doesn't rest on colour (Lemon is 1.4:1 on the ground); forced colours swap both for Highlight.
export const SEGMENT_ON = 'bg-field-lemon text-on-field shadow-[inset_0_0_0_2px_var(--color-on-field)]';
export const SEGMENT_OFF = 'hover:bg-ground-2';
