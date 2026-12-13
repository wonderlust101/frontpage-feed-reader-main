// A dialog's or form's buttons: the main one first in the code, so it is on top when they stack full width on phones (a
// label wraps rather than overflow at a large text size, the button growing) and on the right in a row from sm.

export const ACTION_ROW = 'grid grid-cols-[minmax(0,1fr)] gap-3 sm:flex sm:flex-row-reverse sm:justify-start';
export const ACTION_BUTTON = 'h-auto! min-h-11 justify-center py-2 text-center';
