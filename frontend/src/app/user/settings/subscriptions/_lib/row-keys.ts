// Arrow keys over the rows of Settings › Subscriptions, as plain data: up and down keep the column (the box stays on
// boxes, the "⋯" on "⋯"), left and right move within a row, Home and End jump to the first and last row. A row with no
// control on screen is passed over.

export interface RowPosition { row: number; column: number }

// `controlsIn(row)` counts a row's controls on screen; it is only asked about the rows the move reaches.
export function rowKeyTarget(key: string, at: RowPosition, rowCount: number, controlsIn: (row: number) => number): RowPosition | null {
    switch (key) {
        case 'ArrowRight':
            return at.column + 1 < controlsIn(at.row) ? { row: at.row, column: at.column + 1 } : null;
        case 'ArrowLeft':
            return at.column > 0 ? { row: at.row, column: at.column - 1 } : null;
        case 'ArrowDown':
            return step(at, 1, at.row + 1, rowCount, controlsIn);
        case 'ArrowUp':
            return step(at, -1, at.row - 1, rowCount, controlsIn);
        case 'Home':
            return step(at, 1, 0, rowCount, controlsIn);
        case 'End':
            return step(at, -1, rowCount - 1, rowCount, controlsIn);
        default:
            return null;
    }
}

function step(at: RowPosition, direction: 1 | -1, from: number, rowCount: number, controlsIn: (row: number) => number): RowPosition | null {
    for (let row = from; row >= 0 && row < rowCount; row += direction) {
        const count = controlsIn(row);

        if (count > 0)
            return row === at.row ? null : { row, column: Math.min(at.column, count - 1) };
    }

    return null;
}
