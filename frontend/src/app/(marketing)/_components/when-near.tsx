'use client';

// A picture the server draws and the browser leaves alone until someone is within a screen of it: only then does its script
// load and React take it over. So the page carries it once, as HTML, and it stays if the script can't load or there is none.

import { use, useEffect, useRef, useState, type ComponentType } from 'react';

type Load<Props> = () => Promise<{ default: ComponentType<Props> }>;

export function whenNear<Props extends object>(load: Load<Props>): ComponentType<Props> {
    // The server's copy, loaded once. A Suspense boundary would put the picture at the page's end, for a script to move in.
    let onServer: ReturnType<Load<Props>> | undefined;

    return function NearPicture(props: Props) {
        const boxRef = useRef<HTMLDivElement>(null);
        const [Picture, setPicture] = useState<ComponentType<Props> | null>(null);

        useEffect(() => {
            const box = boxRef.current;

            if (!box)
                return;

            let isGone = false;

            async function wake() {
                try {
                    const { default: Loaded } = await load();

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

                    observer.disconnect();
                    void wake();
                },
                { rootMargin: '100% 0px' },
            );

            // After a soft navigation there is no server picture to keep.
            if (box.firstElementChild)
                observer.observe(box);
            else
                void wake();

            return () => {
                isGone = true;
                observer.disconnect();
            };
        }, []);

        if (typeof window === 'undefined') {
            onServer ??= load();

            const { default: Drawn } = use(onServer);

            return (
                <div>
                    <Drawn {...props} />
                </div>
            );
        }

        if (Picture) {
            return (
                <div key="live">
                    <Picture {...props} />
                </div>
            );
        }

        // Given as raw HTML, the server's markup is never compared or cleared while React takes over the page around it.
        return <div key="server" ref={boxRef} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: '' }} />;
    };
}
