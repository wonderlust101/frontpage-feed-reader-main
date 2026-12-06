// HealthMark: the four default words and a caller's own label.

import { render } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { HealthMark } from '../../../src/components/ui/health-mark';

describe('HealthMark', () => {
    test('the defaults are the pill words', () => {
        const words = (['healthy', 'stale', 'failing', 'dead'] as const).map((health) => render(<HealthMark health={health} />).container.textContent);

        expect(words).toEqual(['Healthy', 'Quiet lately', "Can't reach", 'Stopped working']);
    });

    test('failing and dead draw the error icon, stale the quiet one, and nothing is drawn with CSS lines', () => {
        const icon = (health: 'healthy' | 'stale' | 'failing' | 'dead') => render(<HealthMark health={health} />).container.querySelector('svg')?.getAttribute('class') ?? '';

        expect(icon('failing')).toContain('lucide-circle-alert');
        expect(icon('dead')).toContain('lucide-circle-alert');
        expect(icon('stale')).toContain('lucide-clock');
        expect(render(<HealthMark health="failing" />).container.querySelector('.health-line')).toBeNull();
    });

    test('a label replaces the default', () => {
        expect(render(<HealthMark health="failing" label="Address broken" />).container.textContent).toBe('Address broken');
    });
});
