// A card of the app with a sticker on its top edge saying what it is.

import type { ReactNode } from 'react';
import { Icon, type IconName } from '@/components/ui/icon';

export interface PictureTag {
    label: string;
    icon: IconName;
    field: string;
    tilt: number;
}

interface LabelledCardProps {
    tag?: PictureTag;
    // The card's own class: what it holds sets its padding.
    className?: string;
    // An extra card only wide screens have room for (landing.css: from 1680px, from 2200px).
    from?: 'wide' | 'widest';
    children: ReactNode;
}

export function LabelledCard({ tag, className = '', from, children }: LabelledCardProps) {
    return (
        <div className="landing-part" data-from={from}>
            {tag && <Tag {...tag} />}
            <div className={`landing-card ${className}`}>{children}</div>
        </div>
    );
}

export function Tag({ label, icon, field, tilt }: PictureTag) {
    return (
        <span className="landing-tag" style={{ background: field, rotate: `${tilt}deg` }}>
            <Icon name={icon} size="inline" />
            {label}
        </span>
    );
}
