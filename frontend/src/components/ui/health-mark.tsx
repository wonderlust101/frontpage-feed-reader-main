// Feed health as an icon and color, with a label that always spells the state out.

import { Icon } from '@/components/ui/icon';

// Dead is failing for long enough (a week or more) that the feed has likely moved or stopped.
export type HealthMarkState = 'healthy' | 'stale' | 'failing' | 'dead';

const HEALTH_CLASSES: Record<HealthMarkState, string> = {
    healthy: 'text-ink-2',
    stale: 'text-warning font-semibold',
    failing: 'text-error font-semibold',
    dead: 'text-error font-semibold',
};

const HEALTH_LABELS: Record<HealthMarkState, string> = {
    healthy: 'Healthy',
    stale: 'Quiet lately',
    failing: "Can't reach",
    dead: 'Stopped working',
};

export function HealthMark({ health, label }: { health: HealthMarkState; label?: string }) {
    return (
        <span data-health={health} className={`inline-flex items-center gap-2 text-meta ${HEALTH_CLASSES[health]}`}>
            <Icon name={health === 'stale' ? 'quiet' : health === 'healthy' ? 'healthy' : 'error'} size="inline" />
            {label ?? HEALTH_LABELS[health]}
        </span>
    );
}
