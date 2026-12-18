// The Reading page's head: its name, the live line of what differs from default with the Saved slot after it, the
// per-device sentence, and, only while this browser refuses to save, the notice on what that means.

import { Icon } from '@/components/ui/icon';
import { useFaceStatus } from '@/features/preferences/hooks/use-face-status';
import { liveLine, type ReadingValues } from '@/features/preferences/reading-settings';
import { SavedStatus } from '../../_components/saved-status';

interface ReadingHeaderProps {
    values: ReadingValues;
    isSavedShown: boolean;
    isBlocked: boolean;
}

// A general guide that covers every major browser; the notice opens it in a new tab, since leaving loses these settings.
const SITE_DATA_HELP = 'https://www.whatismybrowser.com/guides/how-to-enable-cookies/auto';

export function ReadingHeader({ values, isSavedShown, isBlocked }: ReadingHeaderProps) {
    const { isFailed } = useFaceStatus(values.face);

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
                    <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-ui text-ink-2">
                        <span>{liveLine(values, { isFaceFailed: isFailed })}</span>
                        <SavedStatus isShown={isSavedShown} isBlocked={isBlocked} />
                    </p>
                    <p className="mt-1 max-w-(--measure) text-ui text-ink-2">Each device keeps its own reading settings, so your phone and laptop can differ.</p>
                    {isBlocked && (
                        <div className="mt-3 flex max-w-(--measure) items-start gap-2.5 rounded-panel border-[1.5px] border-ink bg-panel px-3.5 py-3 text-ui">
                            <Icon name="info" size="text" className="mt-[0.15em]" />
                            <p>
                                This browser isn&apos;t letting Frontpage save. Your settings work until you close this tab.
                                <span className="mt-1 block text-ink-2">
                                    To keep them, allow site data for Frontpage in your browser settings, then reload; reloading resets them, so set them again
                                    after.{' '}
                                    <a href={SITE_DATA_HELP} target="_blank" rel="noreferrer" className="font-bold text-ink underline underline-offset-3">
                                        How to allow site data
                                    </a>
                                </span>
                            </p>
                        </div>
                    )}
                </div>
            </div>
        </header>
    );
}
