'use client';

import { useState } from 'react';
import { Logo } from '@/components/brand/logo';
import { Stickers } from '@/components/brand/stickers';
import { SkipLink } from '@/components/ui/skip-link';
import { BRAND_FIELD } from '@/features/categories/fields';
import { useCategoryFields } from '@/features/categories/hooks/use-category-fields';
import { PopoverMenu } from '@/components/ui/popover-menu';
import { TextTuner } from '@/features/preferences/components/text-tuner';
import { useReadingSettings } from '@/features/preferences/hooks/use-reading-settings';
import type { TextSetting, TextValues } from '@/features/preferences/reading-settings';
import { HERO_STICKERS } from '../_data/hero-stickers';
import { CATEGORIES, CATEGORY_IDS, CATEGORY_PRESETS } from '../_data/sample-data';
import { SECTIONS } from '../_data/sections';
import { useHeroChoice } from './hero-choice';

const SOURCE_COUNT = CATEGORIES.reduce((total, category) => total + category.sources.length, 0);

export function HeroField() {
    const { choice } = useHeroChoice();
    const [fields] = useCategoryFields(CATEGORY_IDS, CATEGORY_PRESETS);
    const category = CATEGORIES.find((candidate) => candidate.id === choice);
    const fieldColor = category ? fields[category.id].color : BRAND_FIELD.color;
    const caption = category
        ? `${category.name} · ${category.sources.join(', ')}`
        : `All categories · ${SOURCE_COUNT} sources in ${CATEGORIES.length} categories`;

    return (
        <header className="hero-field relative" style={{ color: fieldColor }}>
            <div className="sticker-field bg-current">
                <div className="hero-field-ink on-field mx-auto max-w-page px-gutter pb-12 text-on-field">
                    <div className="flex flex-wrap items-center gap-x-8 gap-y-3 py-5">
                        <SkipLink href="#main" className="focus:top-4 focus:left-4">
                            Skip to content
                        </SkipLink>
                        <p className="flex items-baseline gap-3">
                            <Logo size="md" variant="ink" />
                            <span className="text-ui font-medium">Design system</span>
                        </p>
                        <nav aria-label="Sections" className="order-3 -mx-1 flex w-full flex-wrap gap-1 md:order-none md:w-auto lg:hidden">
                            {SECTIONS.map((section) => (
                                <a key={section.id} href={`#${section.id}`} className="rounded-toggle px-3 py-2.5 text-ui font-medium hover:underline">
                                    {section.label}
                                </a>
                            ))}
                        </nav>
                        <div className="ml-auto">
                            <HeroTuner />
                        </div>
                    </div>

                    <div className="mt-[clamp(1.5rem,5vw,4.5rem)] gap-x-[clamp(2rem,4vw,5rem)] lg:grid lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start">
                        <div>
                            <h1 className="type-specimen">
                                <span className="sr-only">Frontpage design system: </span>
                                Type leads.
                                <br />
                                Color maps.
                            </h1>
                            <p className="mt-8 max-w-[34rem] text-body leading-[1.55] font-medium">
                                Every token and component on this page is live. Pick a category to recolor this field, or open Aa to tune the text.
                            </p>
                        </div>
                        <div className="relative hidden aspect-[4/3] lg:block">
                            <Stickers stickers={HERO_STICKERS} className="stickers-pile" />
                        </div>
                    </div>
                    <p className="mt-6 text-meta font-semibold lg:ml-auto lg:text-right">{caption}</p>
                </div>
            </div>
        </header>
    );
}

// The shared Text tuner behind the hero's Aa, so the page's own type can be tuned while browsing the system.
function HeroTuner() {
    const [open, setOpen] = useState<TextSetting>('size');
    const { values, set } = useReadingSettings();
    const textValues: TextValues = { size: values.size, face: values.face, spacing: values.spacing, length: values.length };

    return (
        <PopoverMenu
            label="Text settings"
            placement="below"
            triggerClassName="tool-button font-display text-ui font-bold tracking-[-0.01em]"
            trigger={
                <>
                    <span aria-hidden="true">Aa</span>
                    <span className="sr-only">Text settings</span>
                </>
            }
        >
            <TextTuner open={open} onOpenChange={setOpen} layout="fit" values={textValues} onChange={set} />
        </PopoverMenu>
    );
}
