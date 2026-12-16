// Moodboard photos are Unsplash stock (credited below); in the app every image comes from the feeds themselves.

import Image, { type StaticImageData } from 'next/image';
import concert from '../../_assets/concert.jpg';
import concourse from '../../_assets/concourse.jpg';
import desk from '../../_assets/desk.jpg';
import fog from '../../_assets/fog.jpg';
import oranges from '../../_assets/oranges.jpg';
import reading from '../../_assets/reading.jpg';
import { FeedIconDemo } from '../demos/feed-icon-demo';
import { MediaRowsDemo, QuietPatternsDemo } from '../demos/media-row-demo';
import { DocSection, Specimen } from './doc-section';

interface MoodPhoto {
    image: StaticImageData;
    alt: string;
    className: string;
}

const MOOD_PHOTOS: MoodPhoto[] = [
    { image: reading, alt: 'Hands holding an e-reader outdoors', className: 'col-span-2 row-span-2' },
    { image: fog, alt: 'A person in a mustard jacket and knit hat facing a foggy valley', className: 'row-span-2' },
    { image: desk, alt: 'A white laptop and a book on a white desk', className: '' },
    { image: concourse, alt: 'Commuters crossing the Grand Central Terminal concourse', className: 'col-span-2' },
    { image: concert, alt: 'Hands raised in a concert crowd under stage lights', className: '' },
    { image: oranges, alt: 'Oranges on a tree against a clear blue sky', className: '' },
];

const CREDITS = [
    { name: 'James Tarbotton', url: 'https://unsplash.com/photos/gm18kqu9TxQ' },
    { name: 'Luke Pamer', url: 'https://unsplash.com/photos/oUhr-qMTJoc' },
    { name: 'Nadir Balcikli', url: 'https://unsplash.com/photos/wE9nUW7tMmk' },
    { name: 'Nicolai Berntsen', url: 'https://unsplash.com/photos/2Qm47LI0W1c' },
    { name: 'Desi Mendoza', url: 'https://unsplash.com/photos/CuSHBGBdXc0' },
    { name: 'Brian Jimenez', url: 'https://unsplash.com/photos/ch-mPpglKjQ' },
];

const IMAGE_RULES = [
    'Photos keep their own color: never tinted, never under a gradient, never with text laid over them.',
    'Media rows crop to 3:2 (3:1 above the title on a phone), the article view to 16:9; corners match the controls at 10px.',
    'Alt text comes from the feed; when the feed has none, the image is decorative.',
    'No image, or one that fails? The article shows its quiet pattern, never a gray box. On a phone, a Media row whose feed sent no image is text only; one whose image fails keeps its band, with the pattern.',
];

export function ImagerySection() {
    return (
        <DocSection
            id="imagery"
            title="Imagery"
            intro="Frontpage's pictures come from the feeds, so the system never styles them away. They sit as they are, cut cleanly, next to flat fields and ink type. The moodboard sets the tone: everyday, crisp, calm, and about anything a reader follows."
        >
            <Specimen title="Moodboard" stage="none">
                <div className="grid auto-rows-[9rem] grid-cols-2 gap-3 [grid-auto-flow:dense] md:auto-rows-[12rem] md:grid-cols-4">
                    {MOOD_PHOTOS.slice(0, 2).map((photo) => (
                        <MoodTile key={photo.alt} photo={photo} />
                    ))}
                    <div className="flex flex-col justify-between rounded-control bg-field-lemon p-5 text-on-field">
                        <span className="font-display text-title leading-[1.05] font-bold md:text-headline tracking-[-0.03em]">Read at your own pace.</span>
                        <span className="text-meta font-semibold">Frontpage · Lemon</span>
                    </div>
                    {MOOD_PHOTOS.slice(2).map((photo) => (
                        <MoodTile key={photo.alt} photo={photo} />
                    ))}
                </div>
                <p className="mt-4 text-meta text-muted">
                    Moodboard photos from Unsplash by{' '}
                    {CREDITS.map((credit, index) => (
                        <span key={credit.name}>
                            <a href={credit.url} className="underline hover:text-ink">
                                {credit.name}
                            </a>
                            {creditSeparator(index)}
                        </span>
                    ))}
                </p>
            </Specimen>

            <Specimen
                title="Feed icons"
                stage="frame"
                description="Sticker above, tile below. A solid icon fills the paper face; a transparent mark sits on paper with a margin; a mostly light mark goes on an ink square. A favicon under 32 px is enlarged with hard pixel edges. No icon, a logo wider than 2:1 or under 16 px, or a file that fails to load shows the letter (the tile has its category color only then). The sticker keeps its tilt, ink edge and paper face in both themes; the tile never tilts. Sample icons are drawn for this page."
            >
                <FeedIconDemo />
            </Specimen>

            <Specimen title="Rules">
                <ul className="list-disc space-y-2 pl-5 text-ui text-ink-2 marker:text-ink">
                    {IMAGE_RULES.map((rule) => (
                        <li key={rule}>{rule}</li>
                    ))}
                </ul>
            </Specimen>

            <Specimen
                title="In the feed"
                stage="frame"
                description="A Media row: a 150px picture between the time and the text, or a full-width band above the title on a phone. While a picture loads its box is a flat tint; with no picture, or after one fails, the article's quiet pattern fills the same box."
            >
                <MediaRowsDemo />
            </Specimen>

            <Specimen
                title="Quiet patterns"
                stage="frame"
                description="Seven soft shapes seeded by the article, so it always draws the same ones, with its feed's sticker leaning one of four ways. A category's color draws them; No color draws faint ink lines, so a band never reads as a loading skeleton. In dark the shapes take the full color, the filled ones at half the size, on the plain ground."
            >
                <QuietPatternsDemo />
            </Specimen>
        </DocSection>
    );
}

function MoodTile({ photo }: { photo: MoodPhoto }) {
    return (
        <div className={`relative overflow-hidden rounded-control ${photo.className}`}>
            <Image src={photo.image} alt={photo.alt} fill sizes="(min-width: 768px) 50vw, 100vw" className="object-cover" placeholder="blur" />
        </div>
    );
}

// ", " between names, " and " before the last one, "." after it.
function creditSeparator(index: number): string {
    if (index === CREDITS.length - 1)
        return '.';

    if (index === CREDITS.length - 2)
        return ' and ';

    return ', ';
}
