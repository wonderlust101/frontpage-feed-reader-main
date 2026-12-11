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
    ArrowUp,
    ArrowUpToLine,
    BellRing,
    Bookmark,
    BookmarkCheck,
    BookmarkPlus,
    ChartColumn,
    Check,
    CheckCheck,
    ChevronDown,
    ChevronRight,
    CircleAlert,
    CircleCheck,
    CircleDot,
    CircleHelp,
    CircleUser,
    CircleX,
    Clock,
    CloudOff,
    Coffee,
    Copy,
    Download,
    Ellipsis,
    ExternalLink,
    Eye,
    EyeOff,
    FileDown,
    FileUp,
    Flame,
    FolderInput,
    FolderOpen,
    FolderPlus,
    Globe,
    Grid3x3,
    GripVertical,
    Highlighter,
    Hourglass,
    Inbox,
    Info,
    Keyboard,
    LayoutGrid,
    LayoutList,
    Lightbulb,
    Link,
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
    Pencil,
    Pin,
    PinOff,
    Plus,
    RefreshCw,
    Rows3,
    Rss,
    Search,
    SearchX,
    Settings,
    Share2,
    SlidersHorizontal,
    Sparkles,
    Sun,
    SunMoon,
    Tag,
    Tags,
    Trash2,
    TriangleAlert,
    Type,
    Undo2,
    User,
    WifiOff,
    X,
    type LucideIcon,
} from 'lucide-react';

export type IconSize = 'inline' | 'action' | 'nav';

interface IconProps {
    name: IconName;
    size?: IconSize;
    label?: string;
    className?: string;
}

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

    'mark-read': Check,
    'mark-unread': CircleDot,
    'mark-all-read': CheckCheck,
    save: BookmarkPlus,
    'saved-item': BookmarkCheck,
    share: Share2,
    'copy-link': Link,
    copy: Copy,
    'open-original': ExternalLink,
    'reading-time': Clock,
    'hide-read': EyeOff,
    'show-read': Eye,
    undo: Undo2,

    'text-size': ALargeSmall,
    'text-smaller': AArrowDown,
    'text-larger': AArrowUp,
    'reading-face': Type,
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
    error: CircleAlert,
    dismiss: CircleX,
    info: Info,
    offline: WifiOff,
    'cloud-off': CloudOff,
    loading: LoaderCircle,
    notification: BellRing,

    account: CircleUser,
    guest: User,
    'sign-in': LogIn,
    'sign-out': LogOut,
    'show-password': Eye,
    'hide-password': EyeOff,
    shortcuts: Keyboard,
    help: CircleHelp,

    'empty-inbox': Inbox,
    'empty-folder': FolderOpen,
    'folder-plus': FolderPlus,
    'no-results': SearchX,
    'caught-up': Coffee,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof ICONS;

export const ICON_SIZES: Record<IconSize, { px: number; className: string }> = {
    inline: { px: 16, className: 'size-4' },
    action: { px: 20, className: 'size-5' },
    nav: { px: 24, className: 'size-6' },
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
