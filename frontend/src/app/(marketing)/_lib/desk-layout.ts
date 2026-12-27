// Where the stickers lie around the hero's words, and the straight rows they line up in on the sample page. Sums only:
// sticker-story.ts measures the page and draws the answer.

import { clamp, mix, soft } from './easing';
import { FLIGHT } from './sticker-flight';

export interface Box {
    left: number;
    right: number;
    top: number;
    bottom: number;
}

export type PieceKind = 'story' | 'tab' | 'letter' | 'topic';

// A corner of the hero, how far in from its two edges, and the lean. In the stickers' own size (em), so a corner's group
// stays together on any shape of screen; on the widest, x is a share (%) of the open space beside the words and y of the
// hero's height, so the groups spread out with it.
export interface Spot {
    corner: 'tl' | 'tr' | 'bl' | 'br';
    x: number;
    y: number;
    tilt: number;
}

export interface DeskPiece {
    kind: PieceKind;
    width: number;
    height: number;
    // The first is where it goes; the rest are for when that would cover the words. None: not on this size of screen.
    spots: readonly Spot[];
}

export interface DeskView {
    size: 'phone' | 'desktop' | 'wide';
    width: number;
    heroHeight: number;
    screenHeight: number;
    em: number;
    // The hero's words, line by line.
    words: Box[];
    // The sample's title, and its front sheet.
    title: Box;
    sheet: Box;
    // The scroll at which the sample fills the screen.
    holdsAt: number;
}

export interface PlacedPiece {
    index: number;
    kind: PieceKind;
    width: number;
    height: number;
    // Left (-1) or right (1) of the middle.
    side: -1 | 1;
    home: { x: number; y: number; scale: number; tilt: number };
    slot: { x: number; y: number; scale: number };
    // The upright line it goes down on to pass the title, and when in its journey it turns in from there.
    lane: number | null;
    turnsAt: number;
    // When in the flight it sets off.
    leavesAt: number;
    // Out of sight by then, it slides in from this x instead of coming down.
    slidesFrom: number | null;
}

type Unlined = Omit<PlacedPiece, 'slot' | 'lane' | 'turnsAt' | 'leavesAt' | 'slidesFrom'> & { corner: Spot['corner'] };
type Lined = Unlined & Pick<PlacedPiece, 'slot'>;

interface Row {
    pieces: Unlined[];
    scale: number;
    // One width for round things of different sizes.
    evenWidth: number | null;
    width: number;
    height: number;
}

// The largest a kind is drawn when lined up.
const LINED_UP_SCALE = {
    phone: { tab: 1.1, story: 1.1, letter: 1, topic: 1 },
    other: { tab: 1.15, story: 1.3, letter: 1.3, topic: 1.3 },
};

export function layDesk(pieces: readonly DeskPiece[], view: DeskView): (PlacedPiece | null)[] {
    const homes = onlyPairedStories(pieces.map((piece, index) => findHome(piece, index, view)), view);
    const lined = lineUp(homes.filter((piece) => piece !== null), view);
    const placed = new Map(schedule(lined, view).map((piece) => [piece.index, piece]));

    return pieces.map((_, index) => placed.get(index) ?? null);
}

// The first of its spots that leaves the words clear.
function findHome(piece: DeskPiece, index: number, view: DeskView): Unlined | null {
    const { kind, width, height } = piece;

    for (const spot of piece.spots) {
        const { x, y } = placeOf(spot, view);
        const scale = homeScale(kind, x, view);

        if (!touchesWords({ x, y, width: width * scale, height: height * scale, kind }, view))
            return { index, kind, width, height, corner: spot.corner, side: x < view.width / 2 ? -1 : 1, home: { x, y, scale, tilt: spot.tilt } };
    }

    return null;
}

function placeOf(spot: Spot, view: DeskView) {
    const isWide = view.size === 'wide';
    const beside = Math.min(...view.words.map((word) => word.left), ...view.words.map((word) => view.width - word.right));
    const inX = isWide ? (spot.x / 100) * beside : spot.x * view.em;
    const inY = isWide ? (spot.y / 100) * view.heroHeight : spot.y * view.em;

    return { x: spot.corner.endsWith('l') ? inX : view.width - inX, y: spot.corner.startsWith('t') ? inY : view.heroHeight - inY };
}

// Stories are drawn large, and everything else a little larger toward the edges, so the middle stays quiet.
function homeScale(kind: PieceKind, x: number, view: DeskView): number {
    if (view.size === 'phone')
        return 1;

    if (kind === 'story')
        return view.width < view.heroHeight ? 1.04 : 1.26;

    return 1 + Math.abs(x / view.width - 0.5) * 0.32;
}

function touchesWords(at: { x: number; y: number; width: number; height: number; kind: PieceKind }, view: DeskView): boolean {
    const isPhone = view.size === 'phone';
    const clear = isPhone ? 8 : 0;
    // A phone's stories lean the most, so their corners reach out.
    const reach = isPhone && at.kind === 'story' ? 0.54 : 0.5;
    const [halfWidth, halfHeight] = [at.width * reach + clear, at.height * reach + clear];

    return view.words.some((word) => {
        // A line of text has air over and under its letters.
        const air = (word.bottom - word.top) * 0.12;

        return at.x + halfWidth > word.left && at.x - halfWidth < word.right && at.y + halfHeight > word.top + air && at.y - halfHeight < word.bottom - air;
    });
}

// A phone's two top stories frame the name: one alone looks like a mistake.
function onlyPairedStories(homes: (Unlined | null)[], view: DeskView): (Unlined | null)[] {
    const isTopStory = (piece: Unlined | null) => piece?.kind === 'story' && piece.corner.startsWith('t');

    if (view.size !== 'phone' || homes.filter(isTopStory).length !== 1)
        return homes;

    return homes.map((piece) => (isTopStory(piece) ? null : piece));
}

// Tabs, stories, then the rest, each in a straight row, the rows sharing the sheet's height.
function lineUp(pieces: Unlined[], view: DeskView): Lined[] {
    const { sheet, em } = view;
    const isPhone = view.size === 'phone';
    const [sheetWidth, sheetHeight] = [sheet.right - sheet.left, sheet.bottom - sheet.top];
    const gap = isPhone ? Math.max(6, em * 0.7) : 12;
    const stories = pieces.filter((piece) => piece.kind === 'story').sort((a, b) => a.home.y - b.home.y);
    const groups = [
        pieces.filter((piece) => piece.kind === 'tab'),
        ...(isPhone ? [stories.slice(0, 2), stories.slice(2)] : [stories]),
        pieces.filter((piece) => piece.kind === 'letter' || piece.kind === 'topic'),
    ];
    const rows = groups.filter((group) => group.length > 0).map((group) => fitRow(group, sheetWidth * (isPhone ? 0.92 : 0.9), gap, view));
    const gaps = Math.max(1, rows.length - 1);
    const room = sheetHeight * 0.9;
    const tall = rows.reduce((sum, row) => sum + row.height, 0);
    const fit = Math.min(1, room / (tall + gap * 2 * (rows.length - 1)));
    // Any height left over goes between the rows.
    const air = clamp((room * 0.94 - tall * fit) / gaps, gap * 2 * fit, sheetHeight * (isPhone ? 0.05 : 0.1));
    let y = (sheet.top + sheet.bottom) / 2 - (tall * fit + air * (rows.length - 1)) / 2;

    return rows.flatMap((row) => {
        const top = y;
        let x = (sheet.left + sheet.right) / 2 - (row.width * fit) / 2;

        y += row.height * fit + air;

        return row.pieces
            .toSorted((a, b) => a.home.x - b.home.x)
            .map((piece) => {
                const scale = (row.evenWidth === null ? row.scale : (row.evenWidth / piece.width) * row.scale) * fit;
                const width = piece.width * scale;
                const slot = { x: x + width / 2, y: top + (piece.kind === 'story' ? piece.height * scale : row.height * fit) / 2, scale };

                x += width + gap * fit;

                return { ...piece, slot };
            });
    });
}

function fitRow(pieces: Unlined[], room: number, gap: number, view: DeskView): Row {
    const { kind } = pieces[0]!;
    const evenWidth = kind === 'letter' || kind === 'topic' ? Math.min(...pieces.map((piece) => piece.width)) : null;
    const gaps = gap * (pieces.length - 1);
    const wide = evenWidth === null ? pieces.reduce((sum, piece) => sum + piece.width, 0) : evenWidth * pieces.length;
    const scale = Math.min(LINED_UP_SCALE[view.size === 'phone' ? 'phone' : 'other'][kind], (room - gaps) / wide);

    return { pieces, scale, evenWidth, width: wide * scale + gaps, height: (evenWidth ?? Math.max(...pieces.map((piece) => piece.height))) * scale };
}

// Who leaves when, and by which way: the nearest first, a few at a time.
function schedule(pieces: Lined[], view: DeskView): PlacedPiece[] {
    const isPhone = view.size === 'phone';
    const middle = (view.sheet.left + view.sheet.right) / 2;
    const [firstLeaves, firstSlides] = isPhone ? [0.08, 0.4] : [0.06, 0.44];
    // By the time the page fills the screen, these have long scrolled off the top.
    const isFar = (piece: Lined) => (piece.home.y + (piece.height * piece.home.scale) / 2 + 24) / view.holdsAt < 0.72;
    const spread = (index: number, count: number) => index / Math.max(1, count - 1);
    const far = pieces.filter(isFar).sort((a, b) => a.slot.y - b.slot.y || a.slot.x - b.slot.x);
    const near = pieces.filter((piece) => !isFar(piece)).sort((a, b) => (isPhone ? b.side - a.side : 0) || b.home.y - a.home.y);

    return [
        ...far.map((piece, index) => ({
            ...piece,
            lane: null,
            turnsAt: 0.9,
            leavesAt: firstSlides + (FLIGHT.linedUp - FLIGHT.slide - firstSlides) * spread(index, far.length),
            slidesFrom: piece.slot.x + (piece.slot.x < middle ? -1 : 1) * (isPhone ? 50 : 110),
        })),
        ...near.map((piece, index) => ({
            ...piece,
            ...wayAround(piece, view),
            leavesAt: firstLeaves + (FLIGHT.linedUp - firstLeaves - FLIGHT.move) * spread(index, near.length),
            slidesFrom: null,
        })),
    ];
}

// A sticker whose way would cross the sample's title goes down beside it, then in. A phone's title starts at the left, so
// there all of them pass it on the right, if it leaves them room.
function wayAround(piece: Lined, view: DeskView): Pick<PlacedPiece, 'lane' | 'turnsAt'> {
    const { title } = view;
    const half = (piece.width * piece.home.scale) / 2;
    let lane: number | null = null;

    if (view.size === 'phone')
        lane = title.right < view.width * 0.75 ? Math.max(piece.home.x, title.right + half + 10) : null;
    else if (crossesTitle(piece, title))
        lane = piece.side < 0 ? Math.min(piece.home.x, title.left - half - 16) : Math.max(piece.home.x, title.right + half + 16);

    if (lane === null)
        return { lane, turnsAt: 0.9 };

    // It turns in once it is under the title.
    const under = Math.min(piece.slot.y, title.bottom + (piece.height * piece.home.scale) / 2 + 8);

    for (let share = 0; share <= 1; share += 0.01) {
        if (mix(piece.home.y, piece.slot.y, soft((share - 0.2) / 0.8)) >= under)
            return { lane, turnsAt: Math.min(share, 0.85) };
    }

    return { lane, turnsAt: 0.9 };
}

function crossesTitle({ home, slot, width, height }: Lined, title: Box): boolean {
    for (let share = 0; share <= 1; share += 0.02) {
        const settling = soft((share - 0.3) / 0.7);
        const half = mix(home.scale, slot.scale, settling) / 2;
        const [x, y] = [mix(home.x, slot.x, settling), mix(home.y, slot.y, soft(share / 0.9))];
        const [halfWidth, halfHeight] = [width * half + 14, height * half + 14];

        if (x + halfWidth > title.left && x - halfWidth < title.right && y + halfHeight > title.top && y - halfHeight < title.bottom)
            return true;
    }

    return false;
}
