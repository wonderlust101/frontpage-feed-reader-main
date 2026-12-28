// The catalogue's moods and categories as icons. Apart from icon.tsx, whose icons every page loads: only the pages that
// show the catalogue draw these.

import type { MOODS, MoodId } from '@frontpage/shared/catalogue';
import {
    Bot,
    Briefcase,
    Clapperboard,
    CodeXml,
    Coffee,
    Coins,
    Cpu,
    FlaskConical,
    Gamepad2,
    HeartPulse,
    Landmark,
    Leaf,
    Lightbulb,
    Newspaper,
    Palette,
    PartyPopper,
    Plane,
    Rocket,
    Sparkles,
    Trophy,
    Utensils,
    type LucideIcon,
} from 'lucide-react';

type CategoryId = (typeof MOODS)[number]['categories'][number];

const MOOD_ICONS: Record<MoodId, LucideIcon> = {
    'feed-me': Coffee,
    'teach-me': Lightbulb,
    'pretty-things': Sparkles,
    'have-fun': PartyPopper,
    'catch-me-up': Newspaper,
    'get-nerdy': Rocket,
};

const CATEGORY_ICONS: Record<CategoryId, LucideIcon> = {
    'food-cooking': Utensils,
    'health-wellness': HeartPulse,
    science: FlaskConical,
    culture: Landmark,
    design: Palette,
    travel: Plane,
    environment: Leaf,
    gaming: Gamepad2,
    sports: Trophy,
    entertainment: Clapperboard,
    'world-news': Newspaper,
    business: Briefcase,
    finance: Coins,
    programming: CodeXml,
    'artificial-intelligence': Bot,
    technology: Cpu,
};

export function MoodIcon({ mood }: { mood: MoodId }) {
    const Glyph = MOOD_ICONS[mood];

    return <Glyph strokeWidth={2} aria-hidden="true" />;
}

// A category the API knows before this build does takes its mood's icon.
export function CategoryIcon({ id, mood }: { id: string; mood: MoodId }) {
    const Glyph = (CATEGORY_ICONS as Record<string, LucideIcon | undefined>)[id] ?? MOOD_ICONS[mood];

    return <Glyph strokeWidth={2} aria-hidden="true" />;
}
