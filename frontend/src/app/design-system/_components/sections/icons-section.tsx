import { ICON_SIZES, Icon, type IconName, type IconSize } from '@/components/ui/icon';
import { HOME_NAME } from '@/lib/home-name';
import { DocSection, Specimen } from './doc-section';

interface IconGroup {
    title: string;
    description: string;
    items: [IconName, string][];
}

const ICON_GROUPS: IconGroup[] = [
    {
        title: 'Navigation',
        description: 'Sidebar, top bar and moving between views.',
        items: [
            ['all-items', HOME_NAME],
            ['categories', 'Categories'],
            ['saved', 'Saved'],
            ['digest', 'Digest'],
            ['analytics', 'Analytics'],
            ['search', 'Search'],
            ['settings', 'Settings'],
            ['menu', 'Menu'],
            ['close', 'Close'],
            ['back', 'Back'],
            ['expand', 'Expand'],
            ['next', 'Next'],
        ],
    },
    {
        title: 'Feeds',
        description: 'Adding, organizing and maintaining sources.',
        items: [
            ['add-feed', 'Add Feed'],
            ['feed', 'RSS feed'],
            ['newsletter', 'Newsletter'],
            ['website', 'Website'],
            ['edit', 'Edit'],
            ['delete', 'Delete / unsubscribe'],
            ['import-opml', 'Import OPML'],
            ['export-opml', 'Export OPML'],
            ['refresh', 'Refresh'],
            ['reorder', 'Reorder'],
            ['more', 'More actions'],
            ['filter', 'Filter'],
            ['sort', 'Sort'],
        ],
    },
    {
        title: 'Reading',
        description: 'Actions on an item, in the list and in the article view.',
        items: [
            ['mark-read', 'Mark Read'],
            ['mark-unread', 'Mark unread'],
            ['mark-all-read', 'Mark All Read'],
            ['save', 'Save for later'],
            ['saved-item', 'Saved'],
            ['share', 'Share'],
            ['copy-link', 'Copy Link'],
            ['copy', 'Copy'],
            ['open-original', 'Open Original'],
            ['reading-time', 'Reading time'],
            ['hide-read', 'Hide read'],
            ['show-read', 'Show read'],
            ['undo', 'Undo'],
        ],
    },
    {
        title: 'Reading Settings',
        description: 'The reader settings and accessibility preferences.',
        items: [
            ['text-size', 'Text size'],
            ['reading-face', 'Reading face'],
            ['density', 'Density'],
            ['layout-list', 'List layout'],
            ['layout-media', 'Media layout'],
            ['layout-cards', 'Cards layout'],
            ['theme-light', 'Light theme'],
            ['theme-dark', 'Dark theme'],
            ['theme-auto', 'Auto theme'],
            ['accessibility', 'Accessibility'],
        ],
    },
    {
        title: 'AI and Analytics',
        description: 'Summaries, tagging and reading habits.',
        items: [
            ['ai-summary', 'AI Summary'],
            ['auto-tag', 'Auto-tag'],
            ['highlights', 'Weekly highlights'],
            ['suggestion', 'Suggestion'],
            ['streak', 'Reading streak'],
            ['reading-chart', 'Reads over time'],
            ['heatmap', 'Activity heatmap'],
            ['export-data', 'Export data'],
        ],
    },
    {
        title: 'Status',
        description: 'Feed health, feedback and system state. Always paired with a text label.',
        items: [
            ['healthy', 'Healthy / success'],
            ['stale', 'Stale'],
            ['failing', 'Failing'],
            ['error', 'Error'],
            ['dismiss', 'Dismiss'],
            ['info', 'Info'],
            ['offline', 'Offline'],
            ['online', 'Online'],
            ['unplugged', 'Unplugged'],
            ['broken-link', 'Broken link'],
            ['article', 'Article'],
            ['calendar', 'Calendar'],
            ['visit', 'Visit site'],
            ['subscriptions', 'Subscriptions'],
            ['favorites', 'Favorites'],
            ['cloud-off', 'Couldn’t load'],
            ['loading', 'Loading'],
            ['notification', 'New items'],
        ],
    },
    {
        title: 'Account and Help',
        description: 'Signing in, the guest session and getting help.',
        items: [
            ['account', 'Account'],
            ['guest', 'Guest'],
            ['sign-in', 'Sign In'],
            ['sign-out', 'Sign Out'],
            ['shortcuts', 'Keyboard shortcuts'],
            ['help', 'Help'],
        ],
    },
    {
        title: 'Landing Page',
        description: 'The sample front page’s made-up categories, and what the accessibility rows name.',
        items: [
            ['sport', 'Sport'],
            ['news', 'News'],
            ['sound', 'Screen reader'],
            ['contrast', 'High contrast'],
        ],
    },
    {
        title: 'Moods',
        description: 'The six moods a new reader picks from, always on their round stickers.',
        items: [
            ['mood-feed-me', 'Feed Me'],
            ['mood-teach-me', 'Teach Me Something'],
            ['mood-pretty-things', 'Show Me Pretty Things'],
            ['mood-have-fun', 'Let’s Have Fun'],
            ['mood-catch-me-up', 'Catch Me Up'],
            ['mood-get-nerdy', 'Let’s Get Nerdy'],
        ],
    },
    {
        title: 'Empty States',
        description: 'Shown large, above a sentence that says what happened and what to do next.',
        items: [
            ['empty-inbox', 'No feeds yet'],
            ['folder-plus', 'No categories yet'],
            ['caught-up', 'All caught up'],
        ],
    },
];

const SIZE_SCALE: { size: IconSize; use: string }[] = [
    { size: 'inline', use: 'Inline with metadata and tags' },
    { size: 'action', use: 'Buttons and item actions' },
    { size: 'nav', use: 'Navigation and empty states' },
];

export function IconsSection() {
    return (
        <DocSection
            id="icons"
            title="Icons"
            intro="Lucide icons at one stroke weight, 1.75px at every size, drawn in the current text color. Call sites use app names like mark-read, never the drawing’s name. An icon always sits beside a text label or carries an accessible name; it never carries meaning alone."
        >
            <Specimen title="Sizes">
                <ul className="grid gap-6 sm:grid-cols-3">
                    {SIZE_SCALE.map((step) => (
                        <li key={step.size} className="flex items-center gap-4">
                            <span className="grid size-12 place-items-center rounded-control border border-edge bg-ground">
                                <Icon name="saved" size={step.size} />
                            </span>
                            <span>
                                <span className="block text-ui font-semibold">
                                    {ICON_SIZES[step.size].px}px · {step.size}
                                </span>
                                <span className="block text-meta text-ink-2">{step.use}</span>
                            </span>
                        </li>
                    ))}
                </ul>
            </Specimen>

            <div className="grid gap-14 2xl:grid-cols-2 2xl:gap-x-10">
                {ICON_GROUPS.map((group) => (
                    <Specimen key={group.title} title={group.title} description={group.description}>
                        <ul className="grid grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-4">
                            {group.items.map(([name, label]) => (
                                <li key={name} className="flex items-center gap-3 rounded-toggle px-2 py-2.5 transition-colors hover:bg-ground">
                                    <Icon name={name} size="nav" />
                                    <span className="min-w-0">
                                        <span className="block text-ui leading-tight font-semibold">{label}</span>
                                        <code className="block text-meta text-muted">{name}</code>
                                    </span>
                                </li>
                            ))}
                        </ul>
                    </Specimen>
                ))}
            </div>
        </DocSection>
    );
}
