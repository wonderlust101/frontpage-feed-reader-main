// One setting on a Settings page: its name, a line of help, and its control under them, no wider than max(27rem, 24em)
// so it grows with large text. Rows are ruled apart; the last one has no rule under it.

import type { ReactNode } from 'react';

interface SettingRowProps {
    name: string;
    help: string;
    children: ReactNode;
}

export function SettingRow({ name, help, children }: SettingRowProps) {
    return (
        <div className="@container/row py-4 not-last:rule-b">
            <div className="grid grid-cols-[minmax(0,max(27rem,24em))] items-start gap-2.5 @max-[34em]:grid-cols-[minmax(0,1fr)]">
                <div>
                    <h3 className="text-ui font-bold">{name}</h3>
                    <p className="mt-0.5 max-w-(--measure) text-meta text-ink-2">{help}</p>
                </div>
                {children}
            </div>
        </div>
    );
}
