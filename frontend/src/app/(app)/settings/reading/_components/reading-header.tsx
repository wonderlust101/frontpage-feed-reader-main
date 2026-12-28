// The Reading page's head: its name, the per-device sentence with the Saved slot after it, and, only while this browser
// refuses to save, the notice on what that means.

import { Icon } from '@/components/ui/icon';
import { SavedStatus } from '../../_components/saved-status';

interface ReadingHeaderProps {
    isSavedShown: boolean;
    isBlocked: boolean;
}

export function ReadingHeader({ isSavedShown, isBlocked }: ReadingHeaderProps) {
    return (
        <header className="@container">
            <div className="flex items-start gap-3.5">
                <span aria-hidden="true" className="mt-1 grid size-10 flex-none place-items-center rounded-control border-[1.5px] border-control-edge bg-ground-2 text-ink shadow-slab @max-[18em]:hidden">
                    <Icon name="reading" />
                </span>
                <div className="min-w-0">
                    <h1 tabIndex={-1} className="type-headline leading-none font-extrabold tracking-[-0.03em]">
                        Reading
                    </h1>
                    <p className="mt-2 flex max-w-[40em] flex-wrap items-center gap-x-4 gap-y-1.5 text-ui text-ink-2">
                        <span>Each device keeps its own reading settings, so your phone and laptop can differ.</span>
                        <SavedStatus isShown={isSavedShown} isBlocked={isBlocked} />
                    </p>
                    {isBlocked && (
                        <div className="mt-3 flex max-w-[40em] items-start gap-2.5 rounded-panel border-[1.5px] border-ink bg-panel px-3.5 py-3 text-ui">
                            <Icon name="info" size="text" className="mt-[0.15em]" />
                            <p>
                                This browser isn’t letting Frontpage save. Your settings work until you close this tab.
                                <span className="mt-1 block text-ink-2">
                                    To keep them, allow site data for Frontpage in your browser settings, then reload. Reloading resets them, so you’ll need to
                                    set them once more.
                                </span>
                            </p>
                        </div>
                    )}
                </div>
            </div>
        </header>
    );
}
