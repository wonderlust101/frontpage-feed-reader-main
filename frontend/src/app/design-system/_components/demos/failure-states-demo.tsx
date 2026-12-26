'use client';

// What a page says when something is missing: the tilted labels, the quiet bars, the card for a list that failed and the
// drawings of what isn't there. The app's own components; Try Again here only pretends.

import { useTryAgain } from '@/components/feedback/hooks/use-try-again';
import { LoadErrorCard } from '@/components/feedback/load-error-card';
import { FailedArticleRows, FailedDeviceSticker } from '@/components/feedback/failed-rows';
import { QUIET_ACTION, QuietBar, QuietBarButton } from '@/components/feedback/quiet-bar';
import { StateArt, type ArtKind } from '@/components/feedback/state-art';
import { TiltedLabel } from '@/components/feedback/tilted-label';
import { DeviceSticker } from '@/components/ui/device-sticker';

const KINDS: ArtKind[] = ['article', 'category', 'feed', 'page'];

function pretend() {
    return new Promise((resolve) => setTimeout(resolve, 900));
}

export function StateLabelsDemo() {
    return (
        <div className="@container flex flex-wrap items-center gap-x-6 gap-y-5 py-2">
            <TiltedLabel>Didn’t Load</TiltedLabel>
            <TiltedLabel tone="warning" icon="refresh">Trying Again Soon</TiltedLabel>
            <TiltedLabel tone="warning" icon="search">Missing</TiltedLabel>
            <TiltedLabel tone="success" icon="healthy">Back Working</TiltedLabel>
            <TiltedLabel tone="paper" size="small" icon="article">Keep Reading</TiltedLabel>
        </div>
    );
}

export function QuietBarsDemo() {
    const again = <QuietBarButton label="Try Again" busyLabel="Trying…" onPress={pretend} />;

    return (
        <div className="flex flex-col gap-3">
            <QuietBar icon="count" title="Couldn’t load unread count." action={<QuietBarButton label="Count Again" busyLabel="Counting…" onPress={pretend} />}>
                Your articles are all here.
            </QuietBar>
            <QuietBar icon="pictures" title="Some pictures didn’t load." action={again}>
                The words are all here.
            </QuietBar>
            <QuietBar icon="font" title="Literata didn’t load." action={again}>
                Onest is filling in for now.
            </QuietBar>
            <QuietBar icon="feed" title="Quiet since June 30." action={<a href="#states" className={QUIET_ACTION}>Manage in Settings</a>}>
                Nothing’s broken, and we’ll keep checking.
            </QuietBar>
            <QuietBar tone="error" icon="search" title="Your feeds didn’t show up." action={again}>
                You can still search categories and pages.
            </QuietBar>
        </div>
    );
}

export function LoadErrorDemo() {
    const retry = useTryAgain(true);

    return (
        <LoadErrorCard what="Your Articles" line="That’s a hiccup on our side. Try again and we’ll go find them." retry={retry.state} onTryAgain={() => retry.run(pretend)}>
            <FailedArticleRows className="mt-5 -mb-3.5" />
        </LoadErrorCard>
    );
}

export function StateArtDemo() {
    return (
        <div className="grid justify-items-center gap-y-24 px-6 py-14">
            {KINDS.map((kind, index) => (
                <div key={kind} className="@container w-full max-w-80">
                    <StateArt kind={kind} tone={index % 2 === 0 ? 'error' : 'missing'} />
                </div>
            ))}
        </div>
    );
}

export function DeviceStickersDemo() {
    return (
        <div className="flex flex-wrap items-center gap-6 py-2">
            <DeviceSticker kind="computer" />
            <DeviceSticker kind="phone" order={1} />
            <DeviceSticker kind="unknown" order={2} />
            <DeviceSticker kind="phone" order={3} isGone />
            <FailedDeviceSticker />
        </div>
    );
}
