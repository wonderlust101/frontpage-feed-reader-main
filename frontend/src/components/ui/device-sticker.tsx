// A signed-in device's sticker: Sky for a computer, Coral for a phone, no colour for one we don't know. Under it is the
// dashed slot it leaves when that device is signed out.

import type { DeviceKind } from '@frontpage/shared';
import type { Ref } from 'react';
import { Icon, type IconName } from './icon';

const LOOKS: Record<DeviceKind, { icon: IconName; fill: string }> = {
    computer: { icon: 'computer', fill: 'bg-field-sky' },
    phone: { icon: 'phone', fill: 'bg-field-coral' },
    unknown: { icon: 'unknown', fill: 'bg-field-none' },
};

const TILTS = ['-rotate-6', 'rotate-5', '-rotate-3', 'rotate-4'];

interface DeviceStickerProps {
    kind: DeviceKind;
    // Its place in the list: neighbours lean differently.
    order?: number;
    isGone?: boolean;
    // What peels off.
    faceRef?: Ref<HTMLSpanElement>;
}

export function DeviceSticker({ kind, order = 0, isGone = false, faceRef }: DeviceStickerProps) {
    const { icon, fill } = LOOKS[kind];

    return (
        <span aria-hidden="true" className={`device-sticker ${TILTS[order % TILTS.length]}`}>
            <span className="device-sticker-slot" />
            <span ref={faceRef} data-gone={isGone || undefined} className={`device-sticker-face ${fill}`}>
                <Icon name={icon} className="size-5.5 [stroke-width:2.25]" />
            </span>
        </span>
    );
}
