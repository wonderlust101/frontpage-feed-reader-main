// The add-feed dialog once a feed is added: sticker (pressed on once), title, category, description, what came in, Undo
// and Add another feed; Start reading and Done below. As tall as what it says: the dialog's bottom moves, not its top.

import type { Ref } from 'react';
import { FieldDot } from '@/components/app-shell/nav-row';
import { ACTION_BUTTON, ACTION_ROW } from '@/components/ui/action-row';
import { Button } from '@/components/ui/button';
import { FeedSticker } from '@/components/ui/feed-sticker';
import { HealthMark } from '@/components/ui/health-mark';
import { Icon } from '@/components/ui/icon';

interface AddedCardProps {
    titleId: string;
    startRef?: Ref<HTMLButtonElement>;
    feedId: string;
    title: string;
    description: string | null;
    category: { name: string; color: string };
    // "20 articles · latest Dec 4 · found on nngroup.com", or null while the counts load (its line stays reserved).
    details: string | null;
    // A feed with no new article for 30 days (the list's Quiet lately), marked as the list marks it.
    health?: 'stale' | null;
    // The mark's words once its newest article is known ("Quiet since June"), so the card says it once.
    healthLabel?: string;
    // Why Undo didn't work, in place of the details.
    undoProblem?: string | null;
    // The broken feed's title, which this one replaces once the dialog closes; Undo cancels that too.
    replaces?: string | null;
    onStartReading: () => void;
    onAddAnother: () => void;
    onUndo: () => void;
    onDone: () => void;
}

// Underlined text inside a line of text, with a hit area 24px or more tall (WCAG 2.5.8) that doesn't change the line.
const INLINE_ACTION = "relative rounded-sm font-semibold text-ink-2 underline decoration-1 underline-offset-2 after:absolute after:inset-x-0 after:-inset-y-1.5 after:content-[''] hover:text-ink";

// What a description has to say beyond the title, in letters: "Latest articles from " is less.
const LEAST_NEWS = 25;

export function AddedCard(props: AddedCardProps) {
    const { titleId, startRef, feedId, title, description, category, details, health, healthLabel, undoProblem, replaces } = props;
    const { onStartReading, onAddAnother, onUndo, onDone } = props;
    const fold = (text: string) => text.trim().toLowerCase().replace(/\s+/g, ' ');
    // Many feeds' descriptions only repeat the title ("Recent content in …"); those add nothing.
    const [told, named] = [fold(description ?? ''), fold(title)];
    const showsDescription = told !== '' && (!told.includes(named) || told.length - named.length >= LEAST_NEWS);

    return (
        <div className="flex flex-col">
            <div className="flex items-start gap-4">
                <span className="sticker-press mt-1 flex">
                    <FeedSticker feedId={feedId} title={title} size="header" />
                </span>
                <h2 id={titleId} className="type-title min-w-0 text-balance wrap-anywhere sm:type-headline">
                    {title}
                </h2>
            </div>
            {/* What was added comes in line by line, 30ms apart (added-line); Undo and the buttons never move. */}
            <p className="added-line mt-5 text-ui text-ink">
                Added to your feeds, filed under{' '}
                <span className="inline-flex min-h-[1lh] max-w-full items-center align-top">
                    <FieldDot color={category.color} />
                    <strong className="min-w-0 font-semibold wrap-anywhere">{category.name}</strong>.
                </span>
            </p>
            {replaces && (
                <p className="added-line mt-2 text-ui text-ink wrap-break-word [--line:1]">
                    Replaces <strong className="font-semibold">{replaces}</strong> when you close this.
                </p>
            )}
            {showsDescription && <p className="added-line mt-2 line-clamp-3 text-ui text-ink-2 [--line:2]">{description}</p>}
            <p className={`mt-3 min-h-[1lh] text-meta ${undoProblem ? 'font-semibold text-error' : 'text-muted'}`}>
                {undoProblem ? (
                    `${undoProblem} `
                ) : (
                    <>
                        {health && (
                            <>
                                <HealthMark health={health} label={healthLabel} />
                                {'\u00a0· '}
                            </>
                        )}
                        {/* The dot holds on to the word before it, so a wrapped line never starts "· Undo". */}
                        {details && `${details}\u00a0· `}
                    </>
                )}
                <button type="button" aria-label={`Undo, remove ${title}`} onClick={onUndo} className={INLINE_ACTION}>
                    Undo
                </button>
            </p>
            <div data-added-actions className="mt-2">
                <Button variant="quiet" onClick={onAddAnother}>
                    <Icon name="add-feed" size="inline" />
                    Add Another Feed
                </Button>
            </div>
            {/* As the form's: the main button first (on top on phones), on the right beside Done wider. */}
            <div data-added-actions className={`pt-6 ${ACTION_ROW}`}>
                <Button ref={startRef} className={ACTION_BUTTON} onClick={onStartReading}>
                    Start Reading
                    <Icon name="forward" />
                </Button>
                <Button variant="secondary" className={ACTION_BUTTON} onClick={onDone}>
                    Done
                </Button>
            </div>
        </div>
    );
}
