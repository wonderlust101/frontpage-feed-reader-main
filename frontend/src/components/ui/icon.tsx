// Lucide icons behind app-level names, so call sites say what they mean and the drawing can change in one place.

import {
    AArrowDown,
    AArrowUp,
    Accessibility,
    ALargeSmall,
    ArrowDown,
    ArrowDownToLine,
    ArrowDownUp,
    ArrowLeft,
    ArrowRight,
    ArrowUpRight,
    ArrowUp,
    ArrowUpToLine,
    BellRing,
    Bookmark,
    BookmarkCheck,
    BookmarkPlus,
    BookOpen,
    BookOpenText,
    ChartColumn,
    CalendarDays,
    Check,
    CheckCheck,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    CircleCheck,
    CircleDot,
    CircleHelp,
    CircleUser,
    CircleX,
    Clock,
    CloudOff,
    Coffee,
    Contrast,
    Copy,
    Download,
    Ellipsis,
    ExternalLink,
    Eye,
    EyeOff,
    FileDown,
    FileUp,
    Flame,
    FlaskConical,
    FolderInput,
    FolderPlus,
    Hand,
    Globe,
    Grid3x3,
    GripVertical,
    Highlighter,
    Hourglass,
    Inbox,
    Info,
    Keyboard,
    Laptop,
    KeyRound,
    LayoutGrid,
    LayoutList,
    Lightbulb,
    Link,
    MessageSquare,
    ListFilter,
    LoaderCircle,
    Lock,
    LogIn,
    LogOut,
    Mail,
    Menu,
    Moon,
    Newspaper,
    Palette,
    PanelLeftClose,
    PanelLeftOpen,
    PartyPopper,
    Pencil,
    Pin,
    PinOff,
    Plus,
    RefreshCw,
    Rocket,
    Rows3,
    Rss,
    Search,
    Shuffle,
    Settings,
    Settings2,
    Share2,
    SlidersHorizontal,
    Smartphone,
    Sparkles,
    Sun,
    SunMoon,
    Tag,
    Tags,
    Trash2,
    Trophy,
    TriangleAlert,
    Type,
    Undo2,
    User,
    UserRoundPlus,
    Utensils,
    Volume2,
    Plug,
    Unlink,
    Wifi,
    WifiOff,
    X,
    createLucideIcon,
    type LucideIcon,
} from 'lucide-react';

export type IconSize = 'inline' | 'action' | 'nav' | 'text';

interface IconProps {
    name: IconName;
    size?: IconSize;
    label?: string;
    className?: string;
}

// The one error mark (DESIGN.md, Error Is Never Brand): a soft red diamond leaning -7°, its "!" cut out so the surface
// shows through and contrasts it on paper, ink and dark alike.
const SoftDiamond = createLucideIcon('soft-diamond', [
    [
        'path',
        {
            d: 'M14.546 4.081 19.919 9.454a3.6 3.6 0 0 1 0 5.092l-5.373 5.373a3.6 3.6 0 0 1-5.092 0L4.081 14.546a3.6 3.6 0 0 1 0-5.092l5.373-5.373a3.6 3.6 0 0 1 5.092 0ZM10.65 7.6a1.35 1.35 0 0 1 2.7 0v5.2a1.35 1.35 0 0 1-2.7 0ZM10.45 16.4a1.55 1.55 0 1 0 3.1 0 1.55 1.55 0 1 0-3.1 0Z',
            fill: 'currentColor',
            fillRule: 'evenodd',
            stroke: 'none',
            transform: 'rotate(-7 12 12)',
            key: 'diamond',
        },
    ],
]);

// The help icon's "?" without its circle, for a sticker that has an edge of its own.
const QuestionMark = createLucideIcon('question-mark', [
    ['path', { d: 'M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3', key: 'hook' }],
    ['path', { d: 'M12 17h.01', key: 'dot' }],
]);

export const ICONS = {
    'all-items': LayoutList,
    categories: Tags,
    saved: Bookmark,
    digest: Newspaper,
    analytics: ChartColumn,
    search: Search,
    settings: Settings,
    menu: Menu,
    locked: Lock,
    'sidebar-close': PanelLeftClose,
    'sidebar-open': PanelLeftOpen,
    close: X,
    back: ArrowLeft,
    forward: ArrowRight,
    expand: ChevronDown,
    next: ChevronRight,
    // Up a level, inside one area (a Settings page to Settings' home); `back` leaves the area.
    parent: ChevronLeft,

    'add-feed': Plus,
    feed: Rss,
    newsletter: Mail,
    website: Globe,
    edit: Pencil,
    delete: Trash2,
    'import-opml': FileUp,
    'export-opml': FileDown,
    refresh: RefreshCw,
    reorder: GripVertical,
    'move-up': ArrowUp,
    'move-down': ArrowDown,
    'move-top': ArrowUpToLine,
    'move-bottom': ArrowDownToLine,
    'move-to': FolderInput,
    pin: Pin,
    unpin: PinOff,
    palette: Palette,
    manage: SlidersHorizontal,
    more: Ellipsis,
    filter: ListFilter,
    sort: ArrowDownUp,
    shuffle: Shuffle,

    'mark-read': Check,
    'mark-unread': CircleDot,
    'mark-all-read': CheckCheck,
    save: BookmarkPlus,
    'saved-item': BookmarkCheck,
    share: Share2,
    'copy-link': Link,
    // A discussion of an article elsewhere (Hacker News).
    discussion: MessageSquare,
    copy: Copy,
    'open-original': ExternalLink,
    visit: ArrowUpRight,
    'reading-time': Clock,
    'hide-read': EyeOff,
    'show-read': Eye,
    undo: Undo2,

    'text-size': ALargeSmall,
    'text-smaller': AArrowDown,
    'text-larger': AArrowUp,
    'reading-face': Type,
    reading: BookOpenText,
    density: Rows3,
    'layout-list': Rows3,
    'layout-media': LayoutList,
    'layout-cards': LayoutGrid,
    'theme-light': Sun,
    'theme-dark': Moon,
    'theme-auto': SunMoon,
    accessibility: Accessibility,

    'ai-summary': Sparkles,
    'auto-tag': Tag,
    highlights: Highlighter,
    suggestion: Lightbulb,

    streak: Flame,
    'reading-chart': ChartColumn,
    heatmap: Grid3x3,
    'export-data': Download,

    healthy: CircleCheck,
    stale: Hourglass,
    quiet: Clock,
    failing: TriangleAlert,
    error: SoftDiamond,
    dismiss: CircleX,
    info: Info,
    offline: WifiOff,
    online: Wifi,
    unplugged: Plug,
    'broken-link': Unlink,
    article: BookOpen,
    calendar: CalendarDays,
    subscriptions: Settings2,
    favorites: Hand,
    'cloud-off': CloudOff,
    loading: LoaderCircle,
    notification: BellRing,

    account: CircleUser,
    guest: User,
    'create-account': UserRoundPlus,
    'sign-in': LogIn,
    'sign-out': LogOut,
    password: KeyRound,
    computer: Laptop,
    phone: Smartphone,
    'show-password': Eye,
    'hide-password': EyeOff,
    shortcuts: Keyboard,
    help: CircleHelp,
    unknown: QuestionMark,

    'empty-inbox': Inbox,
    'folder-plus': FolderPlus,
    'caught-up': Coffee,

    // A new reader's moods, by their id in the catalogue (MOODS), and a category the empty small front page shows.
    'mood-feed-me': Coffee,
    'mood-teach-me': Lightbulb,
    'mood-pretty-things': Sparkles,
    'mood-have-fun': PartyPopper,
    'mood-catch-me-up': Newspaper,
    'mood-get-nerdy': Rocket,
    science: FlaskConical,

    // The landing page's sample categories, and what its accessibility rows name.
    food: Utensils,
    sport: Trophy,
    news: Newspaper,
    sound: Volume2,
    contrast: Contrast,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof ICONS;

export const ICON_SIZES: Record<IconSize, { px: number; className: string }> = {
    inline: { px: 16, className: 'size-4' },
    action: { px: 20, className: 'size-5' },
    nav: { px: 24, className: 'size-6' },
    // An action icon that grows with the text beside it from 100% up, so a row or button at 200% text keeps its proportions.
    text: { px: 20, className: 'size-[max(1.25rem,1.15em)]' },
};

// Decorative unless `label` is given, then announced as an image.
export function Icon({ name, size = 'action', label, className = '' }: IconProps) {
    const Glyph = ICONS[name];

    return (
        <Glyph
            size={ICON_SIZES[size].px}
            strokeWidth={1.75}
            absoluteStrokeWidth
            aria-hidden={label ? undefined : true}
            aria-label={label}
            role={label ? 'img' : undefined}
            className={`flex-none ${ICON_SIZES[size].className} ${className}`}
        />
    );
}
