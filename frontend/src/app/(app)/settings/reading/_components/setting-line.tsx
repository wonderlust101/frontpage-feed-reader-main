// One Reading setting: its name and help on the left, its control on the right, stacked once the row is under 32em (in
// em, so large text stacks sooner). The control is named by the name and described by the help, through the ids it gets.

import { useId, type ReactNode } from 'react';

export interface LineIds {
    labelId: string;
    helpId: string;
}

interface SettingLineProps {
    name: string;
    help: ReactNode;
    // 'below': the control always sits under the name, as Theme's cards need the row's width.
    place?: 'side' | 'below';
    children: (ids: LineIds) => ReactNode;
}

export function SettingLine({ name, help, place = 'side', children }: SettingLineProps) {
    const id = useId();
    const ids = { labelId: `${id}-name`, helpId: `${id}-help` };
    // A warning under the control doesn't pull the name down: both start at the top then, where centring had them.
    const columns = place === 'side' ? '@min-[32em]/line:grid-cols-[minmax(0,1fr)_auto] @min-[32em]/line:gap-x-8 @min-[32em]/line:has-[[data-quiet-bar]]:items-start' : '';

    return (
        <div className="@container/line">
            <div className={`group/line grid items-center gap-y-3 ${columns}`}>
                <div className="min-w-0">
                    <h3 id={ids.labelId} className="text-ui font-bold">
                        {name}
                    </h3>
                    <p id={ids.helpId} className="mt-0.5 max-w-[40em] text-meta text-ink-2">
                        {help}
                    </p>
                </div>
                <div className="min-w-0 @min-[32em]/line:group-has-[[data-quiet-bar]]/line:mt-0.5">{children(ids)}</div>
            </div>
        </div>
    );
}
