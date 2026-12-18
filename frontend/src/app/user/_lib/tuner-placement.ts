// Where the reader's Text popup opens: the 21.5rem panel in the margin right of the reading column when it fits there with
// a 1rem gap, else the bottom sheet. At 200% text the panel's list would be too cramped, so it is always the sheet.

export type TunerPlacement = 'panel' | 'sheet';

interface PlacementInput {
    // From the reading column's right edge to the bar's inner right edge, where the panel's right edge goes.
    freeMarginPx: number;
    remPx: number;
    isTextAt200: boolean;
}

const PANEL_ROOM_REM = 22.5;

export function tunerPlacement({ freeMarginPx, remPx, isTextAt200 }: PlacementInput): TunerPlacement {
    return !isTextAt200 && freeMarginPx >= PANEL_ROOM_REM * remPx ? 'panel' : 'sheet';
}
