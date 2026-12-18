// Where the reader's Text popup opens: the 21.5rem panel in the margin right of the reading column, else the bottom sheet.
// The panel must still fit at 150% text (the column widens as text grows), so a size step never turns it into the sheet.

export type TunerPlacement = 'panel' | 'sheet';

interface PlacementInput {
    // From the reading column's right edge to the bar's inner right edge, where the panel's right edge goes.
    freeMarginPx: number;
    columnPx: number;
    // The text size now, in percent. 200% is always the sheet: the panel's list would be too cramped.
    sizePercent: number;
    remPx: number;
}

// The panel plus a 1rem gap.
const PANEL_ROOM_REM = 22.5;
// The largest size the panel serves; the column, centred in the reader, grows by half its width gain on each side.
const PANEL_MAX_SIZE = 150;

export function tunerPlacement({ freeMarginPx, columnPx, sizePercent, remPx }: PlacementInput): TunerPlacement {
    if (sizePercent > PANEL_MAX_SIZE)
        return 'sheet';

    const marginAtMax = freeMarginPx - (columnPx * (PANEL_MAX_SIZE / sizePercent - 1)) / 2;

    return marginAtMax >= PANEL_ROOM_REM * remPx ? 'panel' : 'sheet';
}
