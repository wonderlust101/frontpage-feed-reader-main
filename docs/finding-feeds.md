# Finding feeds

The challenge leaves this part open: how somebody new gets from an empty account to a front page worth opening.

## Finding feeds: the decisions

These are the decisions behind it. How each part works is in the sections after this one.

- **The fastest way in: say what you like, not which feeds you want.** A new reader can say "food" or "science" long before they can name a feed. So the welcome asks for moods, has the three most dependable feeds of each category switched on already, and follows them all with one press. Those feeds are stored here before anyone follows them, so the front page has articles straight away.
- **We choose first, and readers can change all of it.** Every category's feeds are ranked by how reliably they send new articles with a photo and a description. That ranking decides what starts on in the welcome and what leads on Discover, so nobody begins with 97 choices. From there every feed can be switched off or added, and Discover shows real articles before you follow anything.
- **Made for casual readers first.** The welcome doesn't expect you to know what a feed is: three small drawings explain it. Somebody who knows can press Skip for Now, paste any site's address into Add Feed or search, and change many feeds at once in Settings. Bringing a list of feeds from another reader (OPML) isn't built yet.
- **The app is explained where you use it.** There are nine short steps on four pages, on the real buttons. A tour never starts by itself, asks after each page whether to go on, and can be stopped and picked up again. One thing shows at a time.

| Turned down                               | Why                                                                         |
| ----------------------------------------- | --------------------------------------------------------------------------- |
| Every feed with a check box on one page   | 96 decisions before the first article                                       |
| Discover as a form with boxes to tick     | It felt like a task. Looking around should feel like reading                |
| A checklist for new readers               | Trying the real buttons teaches more than ticking off a list                |
| One tour through the whole app, in one go | Readers should be able to stop after any page                               |
| The welcome on a single page              | A second page is where a feed can be explained, beside the feeds themselves |

New readers haven't tried this yet, so these are reasons, not results.

## Discover

`/discover` shows readers the catalogue's feeds, grouped by mood, so they can see what a feed writes before they follow it. It is the second section: the header has a tab for it from lg. Below that the drawer has a row, and Discover and the front page's lists have both sections at their top, side by side.

- **The page needs an account, its data doesn't.** The page awaits `requireUser` first, then reads the public `GET /api/guest/discover` through Next's cache (`features/discover/discover-server.ts`), the same answer for every reader for a minute.
- **Nothing in the header moves.** Guests have one section and no tabs, but their header and the loading shell keep the tabs' room (`tabRoom` in `shell-header.tsx`), as the header's end keeps a guest's, so search stays where it is when a reader's shell arrives.
- **Moods, categories, feeds.** Each of the 16 categories opens with its best feed that has a story, then two smaller ones; "All 5 Feeds" unfolds the rest in place. A category or a mood without a feed isn't shown. A feed without a story in the last 30 days says what it writes about instead.
- **A wide page shows more feeds, never bigger ones.** How many show at first is CSS (container queries in `discover.css`, in `em`, so large text gets fewer side by side): three, four from 79em, all of them from about 2560px, where a number takes the button's place. Every feed is in the HTML; the button only shows the rest.
- **Cards are drawn on the server.** Only the lists of categories, the unfolding, Follow, the pictures and the links run in the browser. Times ("2 d ago") are the server's too, so nothing pops in; a date older than a week is the UTC day.
- **A story opens in Frontpage** (`/discover/<feed>/<article>`), or on its own site in a new tab when there is nothing to read. Follow is never inside a story's link.
- **Following changes the card and nothing else.** The button turns to Following, and "In Science" takes the time's place where it fits. Nothing moves, and there is no toast.
- **No sidebar, a list of categories.** It stands in the sidebar's place, at its width, so Discover's feeds line up with the front page's list; below lg it is a row of capsules under the header (`category-stops.tsx`, `capsule-strip.tsx`). The drawer keeps the reader's own list.
- **Stickers are pressed on as the reader gets there.** Every category starts as an empty spot. The one in the middle of the screen is being read (`use-current-category.ts`, an `IntersectionObserver`), and its sticker stays on for the visit. A line joins the ones read one after the other. A check marks a category where the reader follows a feed.
- **A jump holds its goal.** A press in the list, or Surprise Me, brings a category to the middle, puts the focus on its name and keeps it marked until the reader has scrolled 80px. It adds nothing to the browser's history.
- **The visit is remembered above the page** (`features/discover/discover-store.ts`, in the shell), as the page is drawn anew each time: Back finds the same stickers and open categories, and the title that was opened gets the focus where it stood, also after reading on through other articles.
- **An address can lead to a feed or a category.** `/discover?feed=nasa` unfolds the feed's category, brings its card to the middle and puts the focus on Follow; `/discover#science` lands on the category. The address is clean afterwards (`arrive-at.tsx`).
- **"+1" on the Front Page tab** counts the feeds followed since the front page was last open (`front-page-news.tsx`).

## The welcome

A new reader picks moods on page 1, meets their feeds on page 2, and follows them all with one press, beside a small front page that fills up with real stories (`frontend/src/features/welcome/`; `/design-system/welcome` shows it on made-up feeds, without an account).

- **Who sees it.** `/all` sends a signed-in reader without feeds to `/welcome` once, until "seen" is saved in their preferences (`first-stop.ts`); a sign-up leads there directly. The page itself opens for anyone without feeds, so Pick My Moods on the empty front page brings it back, and goes on to `/all` for anyone with some. Both redirects are asked for anew each time: Next would keep `/all`'s answer for a minute and send a reader who has just pressed Skip back.
- **Two steps, and both can be skipped.** One press on Follow is enough, and Skip for Now stands on both pages. The picks stay in a cookie of this browser until Follow, so neither Skip nor a reload loses them.
- **It opens into the front page.** After Follow the welcome stays on the screen until the front page is whole, never an empty one first. From 960px the small front page then grows into it (React's `<ViewTransition>`, `front-page-opening.ts`), and any press, key or turn of the wheel ends that.
- **It follows and saves nothing itself.** `Welcome` takes the Discover answer, the reader's name and their earlier picks, and tells its caller (`welcome-screen.tsx`) about every change, Follow and Skip. The caller answers with what went wrong, or leaves the page.
- **One design on every screen.** Less room gives fewer tiles beside each other, never smaller text. Its styles sit beside its components. The empty front page shares the mood tiles' photos and stickers, so every list page loads their styles too.
- **The small front page follows the picks.** The last pick's story leads, then the other picks', then the newest, and no feed shows twice while another has a story.
- **Page 2 is in the address** (`?page=feeds`, set with the browser's history), so Back returns to page 1 with every pick, and a reload stays where the reader was.
- **Enough is already on.** The three most dependable feeds of each category start on, one mood shows at a time, and Follow counts the feeds of every picked mood, so one press finishes it. Its check boxes are lemon stickers, the only ones in the app that aren't ink.
- **The page's place is plain CSS.** From 960px the page stands in the middle of the screen, measured on page 1, and page 2 grows downward from the same spot. No script moves it, so nothing jumps while the page loads.

## Tours and tips

A new reader learns the app where they use it: a short tour on each of three pages, and one small tip in each of four places (`frontend/src/features/hints/`; `/design-system` shows a step and a tip).

| Place                        | What it teaches                                             | Offered or shown                                                     |
| ---------------------------- | ----------------------------------------------------------- | -------------------------------------------------------------------- |
| Front Page                   | The dot, the categories, search (3 steps)                   | With at least one feed                                               |
| An article                   | Text settings, the ⋯ menu (2 steps)                         | On the first one opened                                              |
| Settings › Subscriptions     | Changing several feeds at once (3 steps)                    | With two feeds or more, unless the reader came to do something there |
| Discover                     | Follow (tip)                                                | On the first visit                                                   |
| A category, a feed, Add Feed | Its own layout, its ⋯ menu, pasting an address (a tip each) | On the first one opened; Add Feed's not on a phone                   |

- **Nothing starts by itself but a tip.** A tour is offered in a note on top of its page, read out once per visit, and starts with a press. Take the Tour in the account menu plays it again, from any page. After each page the bubble asks whether to go on to the next: an article, Discover (its tip is the one step there), Subscriptions.
- **One at a time.** `dueHint` (`due-hint.ts`) is the one place that decides: a tour under way, then the "Verify your email" notice, then a tour's offer, then a tip. The first time, the notice waits for the front page's offer: it comes on the next visit to the front page after the answer, or at once for a reader who gets no offer. During the visit in which the offer was answered, nothing on the other pages waits for it.
- **Every step can be done or skipped.** Doing what it says and Next both lead on. End Tour, Escape and No Thanks end it for good. A tour left halfway waits on its page.
- **Subscriptions is a real job.** Feeds moved during the tour are moved. Next only shows each control: what the tour ticked and turned on goes back when it ends, and nothing the reader had ticked before (`settings/subscriptions/_hooks/use-tour-job.ts`). The two feeds it ticks make room for the reader's own first tick. As it starts, a search is cleared, and from the Categories view it goes to All, which drops what was ticked there.
- **A tip never gets in the way.** It takes no focus, scrolls nothing, waits for its control to be in sight and for the reader to stop typing, and is read out once. Tab goes from its control into it, by the source its popover was opened from (Chrome 137, Firefox 144 and Safari 26 on; before them it is reached at the end of the page, or closed with Escape). Got It, or doing what it says, closes it.
- **Never over what the keyboard is on.** A step's or a tip's bubble goes to another side of its control, or out of sight until the focus has moved on.
- **Seen once, on every device.** What is over is saved in the reader's preferences (`seen`, a list that only grows). If that fails, it is still over for this visit. One hint stands for all categories, and one for all feeds. Accounts from before the release have everything marked as seen except Discover's tip.
- **Only who needs it loads it.** `tour-loader.tsx` fetches the guide's code when a tour or a tip is due.

To add one: give its control a `data-tour` name, add the step to `TOUR_STEPS` (`tour-steps.ts`) or the tip to `tipFor` (`tips.ts`), and, for a new place, a name to `HINTS` in `packages/shared/src/api.ts` with its page in `HINT_OF`. A test fails when a step or a tip points at a name that no control carries.

## Guest mode

Signed-out visitors open `/all` and read the guest catalogue (97 feeds in 16 categories) with no sign-in. Readers and guests share the pages (`/all`, `/category/<slug>`, `/feed/<slug>`, and their `…/<article>` pages); the session cookie picks which shell loads.

- **What a guest gets.** The category sidebar, lists in all three layouts, the reader, search and the last 30 days of articles. A feed with nothing in that window shows the "Quiet lately" state. A list ends with an offer of what an account adds once every article in it is loaded (an empty list shows none), and every article has it after its "Next in …"; a guest's ⋯ menus say the same in one line.
- **Where the data comes from.** The public `/api/guest` endpoints ([The API](api.md)). The site's server caches each page's first articles (`'use cache'`); everything else is read by the browser without cookies, so a guest request never touches a session. `GUEST_SERVER_KEY` ([Environment variables](development.md#environment-variables)) lets the server past the endpoints' per-IP limit.
- **Read state stays on the device.** Read marks and "mark all read" cut-offs are in `localStorage` (`frontpage-guest-read-marks`); an article is unread when it first appeared after the cut-off that applies to it (the first visit minus 24 hours, or a later "mark all read"), unless a mark says otherwise. Marks older than 30 days are dropped.
- **Layouts stay on the device too.** Each page's layout is in the `frontpage-guest-layouts` cookie (a year, the newest 60 pages) so the server draws a page's first paint in its layout; category colours are in `localStorage`. Clearing site data resets all of it.
- **What an account adds.** Following any site with RSS, your own categories (rename, pin, reorder), and read marks and layouts that follow you to every device.
- **If a session ends.** An invalid session goes through `/signed-out` back to the same address as a guest, with a toast offering Sign in.
