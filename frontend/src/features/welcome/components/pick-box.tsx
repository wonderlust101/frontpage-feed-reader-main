// The welcome's check box, a lemon sticker pressed on a little askew (elsewhere in the app they are ink): a check for on, a dash for
// some, an empty dashed spot for off.

import { useEffect, useRef } from 'react';

interface PickBoxProps {
    checked: boolean;
    // Some of what it stands for is on: a screen reader hears "mixed".
    isMixed?: boolean;
    onChange: () => void;
}

export function PickBox({ checked, isMixed = false, onChange }: PickBoxProps) {
    const box = useRef<HTMLInputElement>(null);

    // Only a DOM property says mixed. The dash itself is drawn from data-mixed, so it is there in the first paint.
    useEffect(() => {
        if (box.current)
            box.current.indeterminate = isMixed;
    });

    return <input ref={box} type="checkbox" className="pick-box" data-mixed={isMixed || undefined} checked={checked} onChange={onChange} />;
}
