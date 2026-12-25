// The note a "Move feeds here" link opens Settings with: which category the feeds are for, and how to move them.

import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';

// One line on a wide screen (the Clear button's height and padding), three on a phone; the skeleton reserves the same height.
export const MOVE_NOTE_HEIGHT = 'min-h-[3.875rem] max-md:min-h-[5.25rem]';

export function MoveNote({ name, onClear }: { name: string; onClear: () => void }) {
    return (
        <div className={`flex items-center gap-3 rounded-panel border border-rule-soft bg-ground px-4 py-2 ${MOVE_NOTE_HEIGHT}`}>
            <Icon name="move-to" className="shrink-0" />
            {/* Move Feeds Here brings focus here, so it is read out. */}
            <p tabIndex={-1} data-move-note className="min-w-0 flex-1 text-ui">
                <span className="md:hidden">Choose Select, tick the feeds to move into {name}, then use Move To.</span>
                <span className="max-md:hidden">Tick the feeds to move into {name}, then use Move To.</span>
            </p>
            <Button variant="quiet" onClick={onClear}>
                Clear
            </Button>
        </div>
    );
}
