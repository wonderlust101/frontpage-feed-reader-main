// Feed health as an icon and color, with a label that always spells the state out.

import { Icon, type IconName } from '@/components/ui/icon';

// Amber may pass by itself: `unreachable` never answered, `passing` has any other passing problem. Red needs the reader:
// `failing`, and `dead` once it has for long enough (a week or more) that the feed has likely moved or stopped.
export type HealthMarkState = 'healthy' | 'stale' | 'passing' | 'unreachable' | 'failing' | 'dead';

// The sidebar draws the icon alone, so it shares these.
export const HEALTH_LOOKS: Record<HealthMarkState, { icon: IconName; tone: string; label: string }> = {
    healthy: { icon: 'healthy', tone: 'text-ink-2', label: 'Healthy' },
    stale: { icon: 'quiet', tone: 'text-warning', label: 'Quiet lately' },
    passing: { icon: 'refresh', tone: 'text-warning', label: 'Trying again soon' },
    unreachable: { icon: 'cloud-off', tone: 'text-warning', label: 'Can’t reach' },
    failing: { icon: 'error', tone: 'text-error', label: 'Didn’t load' },
    dead: { icon: 'error', tone: 'text-error', label: 'Stopped working' },
};

export function HealthMark({ health, label }: { health: HealthMarkState; label?: string }) {
    const look = HEALTH_LOOKS[health];

    return (
        <span data-health={health} className={`inline-flex items-center gap-2 text-meta ${look.tone} ${health === 'healthy' ? '' : 'font-semibold'}`}>
            <Icon name={look.icon} size="inline" />
            {label ?? look.label}
        </span>
    );
}
