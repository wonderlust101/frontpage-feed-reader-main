// A press on a modal <dialog>'s backdrop, for one whose content fills it: a click on the dialog itself is then outside. Text
// selected inside and let go of outside gives such a click too, so where the press began counts as well.

import { useRef, type MouseEvent, type PointerEvent } from 'react';

interface BackdropPress {
    onPointerDown: (event: PointerEvent<HTMLDialogElement>) => void;
    isOnBackdrop: (click: MouseEvent<HTMLDialogElement>) => boolean;
}

export function useBackdropPress(): BackdropPress {
    const beganInside = useRef(false);

    return {
        onPointerDown: (event) => {
            beganInside.current = event.target !== event.currentTarget;
        },
        isOnBackdrop: (click) => click.target === click.currentTarget && !beganInside.current,
    };
}
