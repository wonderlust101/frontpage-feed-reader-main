import type { Metadata } from 'next';
import { ColorSection } from './_components/sections/color-section';
import { ComponentsSection } from './_components/sections/components-section';
import { ContentsNav } from './_components/contents-nav';
import { HeroCategorySwitch, HeroChoiceProvider } from './_components/hero-choice';
import { HeroField } from './_components/hero-field';
import { IconsSection } from './_components/sections/icons-section';
import { ImagerySection } from './_components/sections/imagery-section';
import { LogoSection } from './_components/sections/logo-section';
import { PatternsSection } from './_components/sections/patterns-section';
import { SpaceSection } from './_components/sections/space-section';
import { StatesSection } from './_components/sections/states-section';
import { TypeSection } from './_components/sections/type-section';
import { SECTIONS } from './_data/sections';

export const metadata: Metadata = {
    title: 'Design System',
    description: 'Frontpage’s tokens, type and components, shown working.',
    // A reference for the people building Frontpage, not a page for search results.
    robots: { index: false },
};

export default function DesignSystemPage() {
    return (
        <HeroChoiceProvider>
            <div className="flex flex-1 flex-col">
                <HeroField />
                <HeroCategorySwitch />
                <div className="mx-auto grid w-full max-w-page gap-x-16 px-gutter pt-16 lg:grid-cols-[11rem_minmax(0,1fr)]">
                    <ContentsNav entries={SECTIONS} />
                    <main id="main" tabIndex={-1} className="min-w-0">
                        <LogoSection />
                        <ColorSection />
                        <ImagerySection />
                        <TypeSection />
                        <SpaceSection />
                        <IconsSection />
                        <ComponentsSection />
                        <StatesSection />
                        <PatternsSection />
                    </main>
                </div>
                <footer className="mx-auto w-full max-w-page border-t border-rule-soft px-gutter py-8 text-meta text-muted">
                    Frontpage design system · Categories from the guest feeds; articles and some feeds are made up for this page.
                </footer>
            </div>
        </HeroChoiceProvider>
    );
}
