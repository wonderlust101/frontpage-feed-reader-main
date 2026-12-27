'use client';

// A picture the server draws and the browser leaves alone until someone is within a screen of it: only then does its script
// load and React take it over. So the page carries it once, as HTML nobody can use, and it stays if the script can't load.

import { use, useEffect, useRef, useState, type ComponentType } from 'react';

type Load<Props> = () => Promise<ComponentType<Props>>;

interface WhenNearOptions {
    // For a picture with something to use in it: whoever goes by keyboard finds it awake, however far down it is.
    wakesOnTab?: boolean;
}

export function whenNear<Props extends object>(load: Load<Props>, { wakesOnTab = false }: WhenNearOptions = {}): ComponentType<Props> {
    // The server's copy, loaded once. A Suspense boundary would put the picture at the page's end, for a script to move in.
    let onServer: ReturnType<Load<Props>> | undefined;

    return function NearPicture(props: Props) {
        const boxRef = useRef<HTMLDivElement>(null);
        const [Picture, setPicture] = useState<ComponentType<Props> | null>(null);
        const [isSwapped, setIsSwapped] = useState(false);

        useEffect(() => {
            const box = boxRef.current;

            if (!box)
                return;

            const abort = new AbortController();
            let isGone = false;

            async function wake() {
                observer.disconnect();
                abort.abort();

                try {
                    const Loaded = await load();

                    if (!isGone)
                        setPicture(() => Loaded);
                } catch {
                    // The server's picture stays. Thrown on, this would replace the whole landing (app/error.tsx).
                }
            }

            const observer = new IntersectionObserver(
                (entries) => {
                    if (!entries.some((entry) => entry.isIntersecting))
                        return;

                    void wake();
                },
                { rootMargin: '100% 0px' },
            );

            // After a soft navigation there is no server picture to keep.
            if (box.firstElementChild)
                observer.observe(box);
            else
                void wake();

            if (wakesOnTab)
                window.addEventListener('keydown', ({ key }) => key === 'Tab' && void wake(), { signal: abort.signal });

            return () => {
                isGone = true;
                observer.disconnect();
                abort.abort();
            };
        }, []);

        if (typeof window === 'undefined') {
            onServer ??= load();

            const Drawn = use(onServer);

            return (
                <div className="landing-near">
                    <div className="landing-far" aria-hidden="true" inert>
                        <Drawn {...props} />
                    </div>
                </div>
            );
        }

        // The new picture goes in before the old one comes out, both in the same place, and is measured in between: Safari counts
        // only what it has laid out, so without that it sees a shorter page for a moment and scrolls back.
        function endSwap(box: HTMLDivElement | null) {
            if (!box)
                return;

            box.getBoundingClientRect();
            setIsSwapped(true);
        }

        return (
            <div className="landing-near">
                {Picture ? (
                    <div key="live" ref={endSwap}>
                        <Picture {...props} />
                    </div>
                ) : null}
                {/* Given as raw HTML, the server's markup is never compared or cleared while React takes over the page around it. */}
                {isSwapped ? null : (
                    <div key="server" ref={boxRef} className="landing-far" aria-hidden="true" inert suppressHydrationWarning dangerouslySetInnerHTML={{ __html: '' }} />
                )}
            </div>
        );
    };
}
