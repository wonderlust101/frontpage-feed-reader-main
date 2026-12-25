// The framed card a state is told in: its tilted label over the top edge, its sticker in the corner, then the words, the
// one button and what they are about. Its rooms change with its own width and text size, not the screen's.

import type { ComponentProps, ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';

// `className`: the gap above the card, whose label rises 1.5rem over its edge.
interface StateCardProps extends Omit<ComponentProps<'section'>, 'label'> {
    label: ReactNode;
    sticker?: ReactNode;
}

export function StateCard({ label, sticker, children, className = '', ...props }: StateCardProps) {
    return (
        <section {...props} className={`@container relative mr-1 rounded-stage border-2 border-control-edge bg-workspace text-ui shadow-lifted ${className}`}>
            {sticker}
            <div className="px-4 pb-5.5 @min-[36em]:px-8 @min-[36em]:pb-7">
                {/* In the flow, so the words keep clear of it at every text size. */}
                <div data-state-label className="relative -mt-6 mb-3.5 -ml-1 @min-[36em]:mb-5 @min-[36em]:-ml-2">{label}</div>
                {children}
            </div>
        </section>
    );
}

// The lemon circle with the crossed-out cloud: something of ours didn't arrive. It leaves a card too narrow for it and the
// headline (a phone under about 360px, or the largest text).
export function CloudSticker() {
    return (
        <span
            aria-hidden="true"
            data-cloud
            className="absolute top-5.5 right-4 hidden size-16.5 rotate-8 place-items-center rounded-full border-[2.5px] border-on-field bg-field-lemon text-on-field @min-[21em]:grid @min-[36em]:top-4.5 @min-[36em]:right-10 @min-[36em]:size-29.5 @min-[36em]:border-3"
        >
            <Icon name="cloud-off" className="size-8.5 @min-[36em]:size-12.5" />
        </span>
    );
}
