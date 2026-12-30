'use client';

// Below lg (the sidebar a drawer), a bar held under the header: on Settings' home the way back to reading, on a section's
// page the way up to the home and the section's name. It lets go where the header does (large text, short screens).

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { use, useEffect, useRef, useState } from 'react';
import { FieldDot } from '@/components/app-shell/nav-row';
import { Icon } from '@/components/ui/icon';
import { usePinnedHeight } from '@/lib/hooks/use-pinned-height';
import { SETTINGS_HOME } from '@/lib/routes';
import { SettingsBackContext } from '../../_lib/settings-back';
import { settingsSectionAt } from '../../_lib/settings-sections';
import { HeadingLink } from './heading-link';

const BAR_LINK = '-ml-3 flex min-h-11 min-w-0 items-center gap-2 rounded-toggle px-3 text-ui font-semibold hover:bg-ink/6';

export function SectionBar() {
    const section = settingsSectionAt(usePathname());
    const back = use(SettingsBackContext);
    const barRef = useRef<HTMLDivElement>(null);
    // The section's name shows once the page's own heading has scrolled up under the bar, so it is never said twice.
    const [isHeadingInView, setIsHeadingInView] = useState(true);

    usePinnedHeight(barRef, '--section-bar-h');

    useEffect(() => {
        const bar = barRef.current;

        if (!section || !bar)
            return;

        // The page's heading may arrive after the bar (it waits for the library), and Next keeps left pages hidden in the
        // tree, so the visible one is looked for on each scroll: once a frame, and not while the bar is hidden (lg up).
        let frame = 0;

        function update() {
            frame = 0;

            if (!bar?.checkVisibility())
                return;

            const heading = Array.from(document.querySelectorAll<HTMLElement>('main h1')).find((element) => element.checkVisibility());

            setIsHeadingInView(!heading || heading.getBoundingClientRect().bottom > bar.getBoundingClientRect().bottom);
        }

        function onScroll() {
            frame = frame || requestAnimationFrame(update);
        }

        update();
        document.addEventListener('scroll', onScroll, { capture: true, passive: true });

        return () => {
            document.removeEventListener('scroll', onScroll, { capture: true });
            cancelAnimationFrame(frame);
        };
    }, [section]);

    return (
        <div ref={barRef} className="sticky top-(--shell-header-h) z-10 flex min-h-13 items-center justify-between gap-3 border-b border-edge bg-workspace px-gutter [@media(width<=20rem)]:static lg:hidden [@media(max-height:24rem)]:static">
            {section ? (
                <>
                    <HeadingLink href={SETTINGS_HOME} className={`${BAR_LINK} flex-none`}>
                        <Icon name="parent" size="inline" />
                        Settings
                    </HeadingLink>
                    {/* The page's own heading names it for screen readers; this keeps the name in view once that scrolls away
                        (its width held meanwhile, so nothing moves). It rises 4px as it fades in, taking over from the heading
                        that went up under the bar; under reduced motion it only fades. */}
                    <span aria-hidden="true" className={`min-w-0 truncate text-meta text-muted transition-[opacity,translate] duration-150 ease-out motion-reduce:translate-y-0 motion-reduce:duration-150! ${isHeadingInView ? 'translate-y-1 opacity-0' : 'translate-y-0 opacity-100'}`}>
                        {section.label}
                    </span>
                </>
            ) : (
                // As the sidebar's: named and dotted like the page it returns to, a long name cut with "…" and whole in its tooltip.
                <Link href={back.href} title={`Back to ${back.label}`} className={BAR_LINK}>
                    <Icon name="back" size="inline" />
                    {back.color && <FieldDot color={back.color} />}
                    <span className="min-w-0 truncate">Back to {back.label}</span>
                </Link>
            )}
        </div>
    );
}
