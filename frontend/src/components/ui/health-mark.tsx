// Feed health as line form and color, with a label that always spells the state out.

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
    stale: 'Stale',
    failing: 'Failing',
    dead: 'Dead',
};

export function HealthMark({ health, showLabel = true }: { health: HealthMarkState; showLabel?: boolean }) {
    const label = HEALTH_LABELS[health];

    return (
        <span className={`inline-flex items-center gap-2 text-meta ${HEALTH_CLASSES[health]}`}>
            <span className="health-line" data-health={health} aria-hidden="true" />
            {showLabel ? label : <span className="sr-only">Feed {label.toLowerCase()}</span>}
        </span>
    );
}
