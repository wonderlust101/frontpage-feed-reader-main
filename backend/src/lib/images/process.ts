import { createHash } from 'node:crypto';
import decodeBmp from 'decode-bmp';
import sharp, { type Sharp } from 'sharp';
import { UnprocessableEntityError } from '../../errors';
import { draw } from './drawings';
import { hidesPicture, isPhoto } from './svg-content';

export interface PreparedImage {
    bytes: Buffer;
    /** The first 16 hex characters of the SHA-256 of `bytes`. */
    hash: string;
}

export interface PreparedIcon extends PreparedImage {
    /** The shorter side of the icon file in pixels; Infinity for an SVG, sharp at any size. */
    side: number;
}

/** How large an image is shown, in pixels: one frame of an animation. */
export interface FrameSize {
    width: number;
    height: number;
}

interface OpenOptions {
    maxPixels: number;
    animated: boolean;
    /** Rasterise an SVG so its longer side is at least this many pixels (within `maxPixels`). */
    svgMinSide?: number;
}

interface OpenedImage {
    image: Sharp;
    width: number;
    /** One frame's height, for an animation. */
    height: number;
    /** An SVG: it can't be blurry, whatever size it declares. */
    isVector: boolean;
}

interface SvgSize {
    width: number;
    height: number;
    maxPixels: number;
    minSide: number;
}

interface IconMeasure {
    coverage: number;
    lightness: number;
    /** The share of the mark that isn't light, so it shows on paper. */
    drawn: number;
    /** The luminance of the darkest opaque pixel, from 0 to 1. */
    darkest: number;
}

interface IconPlacement {
    isSolid: boolean;
    isOnInk: boolean;
    /** A small raster favicon's size once enlarged by a whole number, with hard pixel edges; null for any other icon. */
    pixelArt: { width: number; height: number } | null;
}

export interface ResizeOptions {
    width: number;
    animated: boolean;
}

interface IcoFrame {
    bytes: Uint8Array;
    width: number;
    height: number;
}

export const ICON_SIZE = 96;
export const ICON_MAX_PIXELS = 4_000_000;
export const IMAGE_MAX_FRAME_PIXELS = 40_000_000;
// Decoding keeps rows in memory, so a wide picture costs more than its pixels say: 2,000,000 × 20 took over 2 GB. This is
// the widest a WebP can be.
const IMAGE_MAX_WIDTH = 16_383;
// An AVIF takes about 18 bytes a pixel to decode, four times as much as any other format.
const AVIF_MAX_PIXELS = 16_000_000;
// An ICO's directory can't name a frame over 256 px. A BMP is decoded in this process, pixel by pixel.
const ICO_BMP_MAX_PIXELS = 512 * 512;

export const MAX_ANIMATION_FRAMES = 100;
// Every frame of an animation is decoded, so this caps the memory one job can take.
export const MAX_ANIMATION_TOTAL_PIXELS = 400_000_000;

const ICON_MIN_SIDE = 16;

// A raster icon smaller than this is a favicon drawn pixel by pixel; it is enlarged with nearest-neighbour scaling.
export const PIXEL_ART_MAX_SIDE = 31;
// Twice the icon size, so a small SVG is drawn sharp rather than scaled up.
const ICON_SVG_MIN_SIDE = 192;
const SVG_DEFAULT_DENSITY = 72;
const ICON_MAX_RATIO = 2;
// The approved mockup: a transparent mark is 74 px inside the 96 px frame.
const ICON_MARK_SIZE = 74;
const ICON_QUALITY = 90;
// A pipeline that runs longer than this is cut off, so one hostile file can't hold a worker.
const PROCESS_TIMEOUT = { seconds: 10 };
const OPAQUE_ALPHA = 250;
const SOLID_MIN_COVERAGE = 0.9;
const SOLID_MAX_RATIO = 1.1;
const LIGHT_MARK_MIN_LIGHTNESS = 0.8;
// A light shape that covers this much of its box (a disc covers 0.79) and has this much drawn on it carries its own logo.
const LIGHT_PLATE_MIN_COVERAGE = 0.6;
const LIGHT_PLATE_MIN_DRAWN = 0.05;
// WordPress answers /apple-touch-icon.png with a plain white square when a site has none.
const BLANK_MIN_LIGHTNESS = 0.99;
// A small mark barely moves the average, so the darkest pixel must be nearly white too (a yellow one is 0.93).
const BLANK_MIN_DARKEST = 0.95;
const INK = '#0a0a0a';
const TRANSPARENT = { r: 0, g: 0, b: 0, alpha: 0 };
const THUMBNAIL_WIDTH = 640;

// A Media row's 150px box, at twice the pixels.
export const SMALL_THUMBNAIL_WIDTH = 320;
const FULL_IMAGE_WIDTH = 1600;
const IMAGE_QUALITY = 75;
const ICO_SIGNATURE = [0x00, 0x00, 0x01, 0x00];
const ICO_MAX_ENTRIES = 16;
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

// One thread per job and no cached decodes, so memory per job is predictable.
sharp.cache(false);
sharp.concurrency(1);

/**
 * Turns a site's icon file into the 96×96 WebP every feed shows.
 *
 * @remarks A full-bleed square fills the frame; any other shape sits 74 px inside it, on an ink square when the mark is
 * light, unless it is a light plate with its own logo on it. ICO files use their largest frame; a raster icon of 31 px or
 * less is enlarged with hard pixel edges.
 * @param source - The icon file's bytes (PNG, SVG, ICO, …).
 * @returns The WebP and its hash, or null when the bytes aren't an image, show nothing (fully transparent, or a white
 * square), are under 16×16, wider or taller than 2:1, or over 4 000 000 pixels, or an SVG that takes too long to draw.
 */
export async function prepareIcon(source: Uint8Array): Promise<PreparedIcon | null> {
    if (isPhoto(source))
        return iconFrom(source);

    const icon = await draw({ source }).catch(() => null);

    return icon && { ...icon, bytes: Buffer.from(icon.bytes) };
}

/**
 * {@link prepareIcon} in the process it is called from.
 *
 * @param source - The icon file's bytes.
 * @returns The WebP and its hash, or null.
 */
export async function iconFrom(source: Uint8Array): Promise<PreparedIcon | null> {
    try {
        const openOptions = { maxPixels: ICON_MAX_PIXELS, animated: false, svgMinSide: ICON_SVG_MIN_SIDE };
        const { image, width, height, isVector } = await openImage(source, openOptions);
        const ratio = Math.max(width, height) / Math.min(width, height);

        if ((!isVector && Math.min(width, height) < ICON_MIN_SIDE) || ratio > ICON_MAX_RATIO)
            return null;

        const measure = await measureIcon(image.clone());

        if (!measure)
            return null;

        const { coverage, lightness, drawn, darkest } = measure;
        const isSolid = coverage >= SOLID_MIN_COVERAGE && ratio <= SOLID_MAX_RATIO;

        if (isSolid && lightness >= BLANK_MIN_LIGHTNESS && darkest >= BLANK_MIN_DARKEST)
            return null;

        const isPlate = coverage >= LIGHT_PLATE_MIN_COVERAGE && drawn >= LIGHT_PLATE_MIN_DRAWN;
        const isOnInk = !isSolid && !isPlate && lightness >= LIGHT_MARK_MIN_LIGHTNESS;
        const isPixelArt = !isVector && Math.min(width, height) <= PIXEL_ART_MAX_SIDE;
        // A whole-number scale keeps every source pixel the same size (16 px → 64 px, not an uneven 74).
        const scale = Math.floor(ICON_MARK_SIZE / Math.max(width, height));
        const pixelArt = isPixelArt ? { width: width * scale, height: height * scale } : null;
        const bytes = await placeIcon(image, { isSolid, isOnInk, pixelArt });

        return { bytes, hash: createHash('sha256').update(bytes).digest('hex').slice(0, 16), side: isVector ? Infinity : Math.min(width, height) };
    } catch {
        return null;
    }
}

/**
 * Turns an article image into a WebP thumbnail: at most 640 px wide (or {@link SMALL_THUMBNAIL_WIDTH}), first frame only.
 *
 * @param source - The image file's bytes.
 * @param width - The widest it may be; 640 by default.
 * @returns The WebP's bytes.
 * @throws {UnprocessableEntityError} not_an_image (422) when the bytes aren't an image, a frame is over 40 000 000 pixels
 * (an AVIF's over 16 000 000) or 16 383 px wide, or an SVG takes too long to draw.
 */
export async function prepareThumbnail(source: Uint8Array, width = THUMBNAIL_WIDTH): Promise<Buffer> {
    return prepareImage(source, { width, animated: false });
}

/**
 * Turns an article image into a WebP for the reader: at most 1600 px wide, animation kept up to 100 frames.
 *
 * @param source - The image file's bytes.
 * @returns The WebP's bytes.
 * @throws {UnprocessableEntityError} not_an_image (422) when the bytes aren't an image, a frame is over 40 000 000 pixels
 * (an AVIF's over 16 000 000) or 16 383 px wide, or an SVG takes too long to draw.
 */
export async function prepareFullImage(source: Uint8Array): Promise<Buffer> {
    return prepareImage(source, { width: FULL_IMAGE_WIDTH, animated: true });
}

/**
 * Turns an article image into a WebP for the reader's reduced-motion setting: at most 1600 px wide, first frame only.
 *
 * @param source - The image file's bytes.
 * @returns The WebP's bytes.
 * @throws {UnprocessableEntityError} not_an_image (422) when the bytes aren't an image, a frame is over 40 000 000 pixels
 * (an AVIF's over 16 000 000) or 16 383 px wide, or an SVG takes too long to draw.
 */
export async function prepareStillImage(source: Uint8Array): Promise<Buffer> {
    return prepareImage(source, { width: FULL_IMAGE_WIDTH, animated: false });
}

/**
 * The size an image is shown in: one frame's, for an animation.
 *
 * @param image - A WebP we made.
 * @returns Its width and height in pixels.
 */
export async function frameSize(image: Buffer): Promise<FrameSize> {
    // Without `animated`, sharp reads the first frame only.
    const { width, height } = await sharp(image).metadata();

    return { width, height };
}

/**
 * Opens any supported image as a sharp pipeline, refusing a frame over the pixel cap before it is decoded.
 *
 * @remarks An animation over 100 frames or 400 000 000 pixels in all is reopened as its first frame. An SVG with a
 * picture inside is refused, since that picture would skip the cap ({@link hidesPicture}).
 * @param source - The file's bytes.
 * @param options - The pixel cap per frame, whether to keep animation, and how large to draw a small SVG.
 * @returns The pipeline and one frame's size.
 * @throws {Error} When the bytes aren't an image, a frame is over the cap, or it is an SVG with a picture inside.
 */
async function openImage(source: Uint8Array, { maxPixels, animated, svgMinSide }: OpenOptions): Promise<OpenedImage> {
    if (startsWith(source, ICO_SIGNATURE))
        return openIcoFrame(source, maxPixels);

    // security: SVG goes in as bytes, never a file path, so librsvg can't resolve local file: references.
    const options = { limitInputPixels: false, failOn: 'error', autoOrient: true } as const;
    const image = sharp(source, { ...options, animated });
    const { format, width, height, pageHeight, pages = 1 } = await image.metadata();
    const frameHeight = pageHeight ?? height;
    const isVector = format === 'svg';

    if (isVector && hidesPicture(source))
        throw new Error('An SVG with a picture inside');

    if (width * frameHeight > (format === 'heif' ? Math.min(maxPixels, AVIF_MAX_PIXELS) : maxPixels))
        throw new Error(`A ${width}×${frameHeight} frame is over the ${maxPixels}-pixel cap`);

    if (!isVector && width > IMAGE_MAX_WIDTH)
        throw new Error(`A picture ${width} px wide is over the cap`);

    if (isVector && svgMinSide)
        return openSvg(source, { width, height, maxPixels, minSide: svgMinSide });

    if (animated && (pages > MAX_ANIMATION_FRAMES || width * frameHeight * pages > MAX_ANIMATION_TOTAL_PIXELS))
        return { image: sharp(source, { ...options, animated: false }), width, height: frameHeight, isVector };

    return { image, width, height: frameHeight, isVector };
}

/**
 * Draws an SVG at a density that makes its longer side at least `minSide`, keeping it within the pixel cap.
 *
 * @param source - The SVG's bytes.
 * @param size - The size it declares at the default 72 dpi, the pixel cap and the wanted longer side.
 * @returns The pipeline and the drawn size.
 */
function openSvg(source: Uint8Array, { width, height, maxPixels, minSide }: SvgSize): OpenedImage {
    const wanted = Math.ceil((SVG_DEFAULT_DENSITY * minSide) / Math.max(width, height));
    const largest = Math.floor(SVG_DEFAULT_DENSITY * Math.sqrt(maxPixels / (width * height)));
    const density = Math.max(SVG_DEFAULT_DENSITY, Math.min(wanted, largest));
    const scale = density / SVG_DEFAULT_DENSITY;
    // security: SVG goes in as bytes, never a file path, so librsvg can't resolve local file: references.
    const image = sharp(source, { limitInputPixels: false, failOn: 'error', density });

    return { image, width: Math.round(width * scale), height: Math.round(height * scale), isVector: true };
}

/**
 * Opens an ICO file's largest frame: a PNG directly, a BMP through decode-bmp.
 *
 * @param source - The ICO file's bytes.
 * @param maxPixels - The pixel cap.
 * @returns The pipeline and the frame's size.
 * @throws {Error} When no entry is readable or the frame is over the cap.
 */
function openIcoFrame(source: Uint8Array, maxPixels: number): OpenedImage {
    const frame = largestIcoFrame(source);

    if (!frame || frame.width * frame.height > maxPixels || frame.width > IMAGE_MAX_WIDTH)
        throw new Error('The ICO has no usable frame');

    if (startsWith(frame.bytes, PNG_SIGNATURE))
        return { image: sharp(frame.bytes, { limitInputPixels: maxPixels }), width: frame.width, height: frame.height, isVector: false };

    const bmpView = new DataView(frame.bytes.buffer, frame.bytes.byteOffset, frame.bytes.byteLength);

    // The BMP header's own size is what decode-bmp allocates for, so it is checked too (its height counts the mask).
    if (Math.abs(bmpView.getInt32(4, true) * bmpView.getInt32(8, true)) / 2 > ICO_BMP_MAX_PIXELS)
        throw new Error('The ICO frame is over the pixel cap');

    const { width, height, data } = decodeBmp(frame.bytes, { icon: true });

    return { image: sharp(Buffer.from(data), { raw: { width, height, channels: 4 } }), width, height, isVector: false };
}

/**
 * Finds an ICO file's largest frame from its directory, without decoding any.
 *
 * @param source - The ICO file's bytes.
 * @returns The frame's bytes and size, or null when no entry points inside the file.
 */
function largestIcoFrame(source: Uint8Array): IcoFrame | null {
    const view = new DataView(source.buffer, source.byteOffset, source.byteLength);
    // security: never decode every entry; a crafted directory can hold 65 535.
    const entryCount = Math.min(view.getUint16(4, true), ICO_MAX_ENTRIES);
    let largest: IcoFrame | null = null;

    for (let i = 0; i < entryCount; i++) {
        const at = 6 + i * 16;

        if (at + 16 > source.length)
            break;

        const size = view.getUint32(at + 8, true);
        const offset = view.getUint32(at + 12, true);

        if (size < 40 || offset + size > source.length)
            continue;

        const frame = icoFrame(source.subarray(offset, offset + size), source[at] || 256, source[at + 1] || 256);

        if (!largest || frame.width * frame.height > largest.width * largest.height)
            largest = frame;
    }

    return largest;
}

/**
 * Sizes one ICO frame: a PNG by its IHDR chunk, a BMP by its directory entry (where a 0 byte means 256).
 *
 * @param bytes - The frame's bytes.
 * @param width - The directory entry's width.
 * @param height - The directory entry's height.
 * @returns The frame and its size.
 */
function icoFrame(bytes: Uint8Array, width: number, height: number): IcoFrame {
    if (!startsWith(bytes, PNG_SIGNATURE))
        return { bytes, width, height };

    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

    return { bytes, width: view.getUint32(16), height: view.getUint32(20) };
}

/**
 * Checks whether bytes start with a signature.
 *
 * @param bytes - The bytes.
 * @param signature - The leading bytes to look for.
 * @returns Whether they match.
 */
function startsWith(bytes: Uint8Array, signature: number[]): boolean {
    return signature.every((byte, i) => bytes[i] === byte);
}

/**
 * Reads an icon's pixels once at 96 px, for how much of the box is opaque, how light the mark is, how much of it isn't
 * and how dark it gets.
 *
 * @param image - The icon's pipeline (a clone; it is consumed).
 * @returns The share of pixels with alpha ≥ 250, the alpha-weighted luminance from 0 to 1, the alpha-weighted share
 * that isn't light and the darkest opaque pixel's luminance; null when every pixel is transparent.
 */
async function measureIcon(image: Sharp): Promise<IconMeasure | null> {
    const { data } = await image.resize(ICON_SIZE, ICON_SIZE, { fit: 'inside' }).ensureAlpha().raw().timeout(PROCESS_TIMEOUT).toBuffer({ resolveWithObject: true });
    let opaque = 0;
    let alphaSum = 0;
    let lightSum = 0;
    let drawnSum = 0;
    let darkest = 1;

    for (let i = 0; i < data.length; i += 4) {
        const alpha = data[i + 3]!;
        const luminance = (0.2126 * data[i]! + 0.7152 * data[i + 1]! + 0.0722 * data[i + 2]!) / 255;

        if (alpha >= OPAQUE_ALPHA) {
            opaque++;
            darkest = Math.min(darkest, luminance);
        }

        if (luminance < LIGHT_MARK_MIN_LIGHTNESS)
            drawnSum += alpha;

        alphaSum += alpha;
        lightSum += luminance * alpha;
    }

    return alphaSum === 0 ? null : { coverage: opaque / (data.length / 4), lightness: lightSum / alphaSum, drawn: drawnSum / alphaSum, darkest };
}

/**
 * Places an icon in the 96 px frame: a solid one fills it, any other sits 74 px inside, on ink when asked.
 *
 * @param image - The icon's pipeline.
 * @param placement - Whether it fills the frame, and whether it goes on the ink square.
 * @returns The WebP's bytes.
 */
async function placeIcon(image: Sharp, { isSolid, isOnInk, pixelArt }: IconPlacement): Promise<Buffer> {
    const kernel = pixelArt ? sharp.kernel.nearest : sharp.kernel.lanczos3;

    if (isSolid)
        return image.resize(ICON_SIZE, ICON_SIZE, { fit: 'cover', kernel }).webp({ quality: ICON_QUALITY }).timeout(PROCESS_TIMEOUT).toBuffer();

    const mark = pixelArt ?? { width: ICON_MARK_SIZE, height: ICON_MARK_SIZE };
    const left = Math.floor((ICON_SIZE - mark.width) / 2);
    const top = Math.floor((ICON_SIZE - mark.height) / 2);
    const { data, info } = await image
        .resize(mark.width, mark.height, { fit: 'contain', background: TRANSPARENT, kernel })
        .extend({ top, bottom: ICON_SIZE - mark.height - top, left, right: ICON_SIZE - mark.width - left, background: TRANSPARENT })
        .ensureAlpha()
        .raw()
        .timeout(PROCESS_TIMEOUT)
        .toBuffer({ resolveWithObject: true });
    // sharp flattens before it resizes whatever the call order, so the ink goes on in a second pass over the placed mark.
    const placed = sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } });

    return (isOnInk ? placed.flatten({ background: INK }) : placed).webp({ quality: ICON_QUALITY }).timeout(PROCESS_TIMEOUT).toBuffer();
}

/**
 * {@link resizeImage}, in a process of its own for anything but a photo.
 *
 * @param source - The image file's bytes.
 * @param options - The widest it may be, and whether to keep animation.
 * @returns The WebP's bytes.
 * @throws {UnprocessableEntityError} not_an_image (422) when the bytes can't be opened or decoded, or an SVG takes too
 * long to draw.
 */
async function prepareImage(source: Uint8Array, options: ResizeOptions): Promise<Buffer> {
    if (isPhoto(source))
        return resizeImage(source, options);

    try {
        return Buffer.from(await draw({ source, resize: options }));
    } catch {
        throw notAnImageError();
    }
}

/**
 * Re-saves an article image as WebP, no wider than `width`, in the process it is called from.
 *
 * @param source - The image file's bytes.
 * @param options - The widest it may be, and whether to keep animation.
 * @returns The WebP's bytes.
 * @throws {UnprocessableEntityError} not_an_image (422) when the bytes can't be opened or decoded.
 */
export async function resizeImage(source: Uint8Array, { width, animated }: ResizeOptions): Promise<Buffer> {
    try {
        const { image } = await openImage(source, { maxPixels: IMAGE_MAX_FRAME_PIXELS, animated });

        return await image.resize({ width, withoutEnlargement: true }).webp({ quality: IMAGE_QUALITY }).timeout(PROCESS_TIMEOUT).toBuffer();
    } catch {
        throw notAnImageError();
    }
}

/**
 * The error for a file that can't be shown as a picture.
 *
 * @returns The 422 to throw.
 */
function notAnImageError(): UnprocessableEntityError {
    return new UnprocessableEntityError('not_an_image', "The file isn't an image we can show");
}
