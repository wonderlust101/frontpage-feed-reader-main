# Frontpage

A feed reader: follow the blogs, newsletters and news sites you like, and read them on one calm front page.

**[Open Frontpage](https://www.readfrontpage.com)** · [Read as a guest, no account](https://www.readfrontpage.com/all) · [See the design system](https://www.readfrontpage.com/design-system)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/front-page-dark.webp">
  <img src="docs/images/front-page-light.webp" alt="A category page in Frontpage: colored categories with unread counts on the left, and today's science articles on the right." width="800">
</picture>

Built for a [Frontend Mentor](https://www.frontendmentor.io) Product Challenge.

## What you can do

- **Read right away.** A guest gets 97 feeds in 16 categories. Read marks stay on the device.
- **Follow any site with a feed.** Paste its address, and Frontpage finds the feed. Or pick from Discover, where you see what a site writes before you follow it.
- **Arrange it your way.** Categories with colors, pins, drag and drop, and a layout for each page: a list, a list with pictures, or cards.
- **Read comfortably.** Choose the text size, up to 200%, the typeface, the width of the lines, light or dark, and more contrast.
- **Change your mind.** Mark as Read, Unsubscribe and Delete Category all have an Undo.
- **Know what's wrong.** When a site stops sending its feed, Frontpage says so in plain words, with one thing to do.

## Worth a look

- **[From an empty account to a front page](docs/finding-feeds.md).** The part the challenge leaves open. New readers pick moods, not feeds. The page says what was turned down, too.
- **[Made for every reader](docs/interface.md).** It is built to work from the keyboard alone, down to moving a category. Text can grow to 200%, on a small phone too. High contrast and reduced motion have their own settings.
- **[Cleaner articles, measured](docs/reports/2026-12-feed-quality.md).** Feeds send share buttons, sign-up boxes and broken summaries along with the text. This report shows how plain rules, without AI, clean them up, tested on 2,500 real articles.
- **[A list that stays quick](docs/api.md#articles).** For a reader with 100 feeds who has read nearly everything, the Unread list used to read 302,079 database pages. Now it reads 4,287.

## Built with

| Part     | Tech                                                              | Hosted on |
| -------- | ----------------------------------------------------------------- | --------- |
| Frontend | Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS v4 | Vercel    |
| Backend  | Express 5 · TypeScript · Bun                                      | Railway   |
| Database | Postgres · Drizzle ORM                                            | Neon      |

Over 6,000 tests run on every pull request, and 100 more in real browsers: Chromium, Firefox and WebKit.

## Run it yourself

You need [Docker](https://docs.docker.com/get-started/get-docker/) and [Bun](https://bun.sh). No accounts, keys or settings files.

```bash
# Before Docker: after it, this fails with a permission error
bun install

# The database, the API, the site and a test inbox; a few minutes the first time
bun run docker:up

# The 97 feeds a guest can read
docker compose run --rm --no-deps backend bun run seed:guest --apply

# Fetch their articles now, not within 15 minutes
docker compose restart backend
```

Open http://localhost:3000/all: the articles are there in under a minute. The code a sign-up asks for lands in the test inbox, http://localhost:8025. More in [Working on it](docs/development.md).

## Documentation

| Read this                                            | For                                                                                       |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| [Finding feeds](docs/finding-feeds.md)               | The welcome, Discover, tours and guests, and the decisions behind them                    |
| [The interface](docs/interface.md)                   | The design system, lists, the sidebar and Settings                                        |
| [Where the code lives](docs/architecture.md)         | The folders, and the rules between them                                                   |
| [Code style](docs/code-style.md)                     | How the code is written and commented                                                     |
| [The API](docs/api.md)                               | Every endpoint, and why lists and changes work as they do                                 |
| [Feeds](docs/feeds.md)                               | Fetching, cleaning and refreshing; the guest catalogue                                    |
| [Accounts and sign-in](docs/auth.md)                 | Sessions, codes, and what guards a page                                                   |
| [Working on it](docs/development.md)                 | Docker, scripts, tests, settings                                                          |
| [Deploying](docs/deploying.md)                       | Railway, Vercel, staging, logs                                                            |
| [Feed quality](docs/reports/2026-12-feed-quality.md) | The report, and its [results for each feed](docs/reports/2026-12-feed-quality-by-feed.md) |

## Not built yet

A digest of the day, search inside articles, saving articles for later, and bringing feeds over from another reader (OPML).

## Credits

The mood photos in the welcome are by [these photographers](docs/photo-credits.md). Articles belong to the sites that publish them; Frontpage links back to each one.
