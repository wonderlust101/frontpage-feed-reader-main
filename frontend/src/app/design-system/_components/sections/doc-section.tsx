import type { ReactNode } from 'react';

interface DocSectionProps {
    id: string;
    title: string;
    intro: string;
    children: ReactNode;
}

type SpecimenStage = 'panel' | 'frame' | 'none';

interface SpecimenProps {
    title: string;
    description?: string;
    stage?: SpecimenStage;
    children: ReactNode;
    className?: string;
}

const STAGE_CLASSES: Record<SpecimenStage, string> = {
    panel: 'mt-6 flex-1 rounded-stage border border-edge bg-ground-2 p-6 md:p-8',
    frame: 'mt-6 flex-1 rounded-stage border border-edge bg-ground p-6 md:p-8',
    none: 'mt-6',
};

export function DocSection({ id, title, intro, children }: DocSectionProps) {
    return (
        <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-24 rule-t pt-8 pb-24">
            <h2 id={`${id}-title`} className="type-display">
                {title}
            </h2>
            <p className="mt-5 max-w-measure type-body text-ink-2">{intro}</p>
            <div className="mt-14 flex flex-col gap-14">{children}</div>
        </section>
    );
}

// Stages: "panel" (tinted, for controls), "frame" (plain ground, for tinted examples), "none" (ruled lists).
export function Specimen({ title, description, stage = 'panel', children, className = '' }: SpecimenProps) {
    return (
        <div className={`flex min-w-0 flex-col ${className}`}>
            <h3 className="type-headline">{title}</h3>
            {description && <p className="mt-2 max-w-measure text-ui text-ink-2">{description}</p>}
            <div className={STAGE_CLASSES[stage]}>{children}</div>
        </div>
    );
}
