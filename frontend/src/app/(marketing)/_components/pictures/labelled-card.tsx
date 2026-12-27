// A card of the app with a sticker on its top edge saying what it is.

import type { CSSProperties, ReactNode } from 'react';
import { Icon, type IconName } from '@/components/ui/icon';
import type { Arrival } from '../../_lib/arrival';

export interface PictureTag {
    label: string;
    icon: IconName;
    field: string;
    tilt: number;
    arrival?: Arrival;
}

interface LabelledCardProps {
    tag?: PictureTag;
    // The card's own class: what it holds sets its padding.
    className?: string;
    // An extra card only wide screens have room for (landing.css: from 1680px, from 2200px).
    from?: 'wide' | 'widest';
    // The card a scene happens in, where it isn't the picture's first (use-scene.ts).
    isMoving?: boolean;
    arrival?: Arrival;
    children: ReactNode;
}

export function LabelledCard({ tag, className = '', from, isMoving, arrival, children }: LabelledCardProps) {
    return (
        <div className="landing-part" data-from={from} data-moves={isMoving || undefined}>
            {tag && <Tag {...tag} />}
            <div className={`landing-card ${className}`} data-arrival={arrival}>{children}</div>
        </div>
    );
}

export function Tag({ label, icon, field, tilt, arrival }: PictureTag) {
    return (
        <span aria-hidden="true" className="landing-tag" data-arrival={arrival} style={{ background: field, '--tilt': `${tilt}deg` } as CSSProperties}>
            <Icon name={icon} size="inline" />
            {label}
        </span>
    );
}
