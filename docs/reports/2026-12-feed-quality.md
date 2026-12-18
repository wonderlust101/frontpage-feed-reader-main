# Feed quality: cleaner summaries and articles without AI

**Project:** Frontpage, an RSS/Atom feed reader
**Stack:** TypeScript, Bun, Express, Postgres, Next.js
**When:** December 2026

## The problem

A feed reader is only as good as the text it shows, and RSS feeds are messy. Each publisher is messy in its own way.

**Summaries.** The one or two lines under each headline in the list were often wrong:

- an image caption ("Photo: Getty Images");
- a byline or a label ("EXCLUSIVE:", "UPDATED 1:05 PM:");
- a newsletter tagline the feed repeats on every item;
- a summary that stopped at "U.S." because the code mistook the abbreviation for the end of a sentence;
- or nothing at all.

**Articles.** Feeds that send the full article send the site's furniture with it:

- share bars and "Related" link lists;
- "The post … appeared first on …" footers;
- sign-up boxes and donate appeals;
- embedded tweets that don't load outside the publisher's page.

**The teaser flag.** The reader has to decide whether an item is the whole article or only a teaser, and that decision drives the "Read the rest" button. It was wrong in about 11% of articles:

- A teaser marked as full gave the reader a cut-off article with no way on to the site.
- A full article marked as a teaser showed a button that led nowhere new.

**Constraints:**

- **No AI summarisation**, to keep costs at zero and output predictable.
- **No third-party services**.
- **No rules written for one site.** The app lets users add any feed, so every fix had to work on feeds it has never seen. A rule for one site also breaks the day that site changes its layout.

## Approach

### 1. Measure before fixing

"Looks cleaner" isn't a result, so the first step was a way to measure quality.

- **A review harness over real feeds:** it ingests 109 live feeds across news, sport, tech, science, food, design and personal blogs.
- **A fixed rubric:**
    - Every summary (2,500+) is graded good, empty, boilerplate, cut mid-sentence, joined (a heading run into a sentence), metadata, or wrong (it repeats the headline or comes from another story).
    - Three articles per feed (327 in total) are graded:
        - clean full article;
        - full article with clutter;
        - teaser, correctly flagged;
        - teaser flag wrong;
        - broken.
- **Parallel graders:** the review was split across several AI reviewer agents, each with the same rubric and a slice of the feeds. I checked their grades against the raw text.
- **Before and after on the same feeds:** every round was compared with the last, so each change has a number attached.

The first review also showed where the effort should go. About two thirds of feeds send only a teaser, and for those the job is a clean opening plus a correct flag. Most of the clutter came from feeds that send full articles.

### 2. Try the obvious fix, and drop it when the evidence says no

**The obvious fix:** when a feed sends only a teaser, fetch the full article from the publisher's page.

- I built it, compared two extraction libraries by hand, and ran the parser in a worker thread with a time limit, because it could stall on malformed HTML.
- The better library gave usable text for 64 of 66 trial articles.

**Why it was dropped:**

- It meant a page fetch every time someone opened an article.
- Its quality depended on each site's layout.
- It showed content the publisher had chosen not to put in the feed.

The owner looked at the result and decided against it. The useful part survived as a plain "open original" button.

### 3. Rule-based methods, one per commit

Each method was built test-first and landed as its own commit, so any one can be reverted without touching the others. A snapshot test over a dozen real feed fixtures records the effect of each commit on actual text.

**Summaries** (set once, when a feed is fetched):

- **Start from the first real paragraph.** Skip kickers, image captions and lines that are only a link, and keep the standfirst.
- **Choose among candidates instead of taking the first text found.** A two-word stub or a "Click here to subscribe" loses to a real sentence.
- **Strip leading labels and bylines.** "UPDATED 1:05 PM:" and "By Jane Smith" go.
- **Sentence ends that understand abbreviations.** "U.S." and "J.K." are not the end of a sentence.
- **Learn each feed's boilerplate.** A sentence that appears in 30% or more of a feed's summaries is that feed's tagline, so it's dropped. This one rule catches promos the code has never seen.
- **Better fallbacks.** When the feed sends nothing, read the page's structured data (JSON-LD) as well as its meta description.

**The teaser flag:**

- **Signals at the end of the text:** a teaser ends in "…", "[…]" or a "Continue reading" link.
- **A minimum length** for items with nothing to compare against.
- **Evidence from the whole feed:** if 80% or more of a feed's items are teasers, its borderline items are teasers too.

**Articles** (cleaned when an article is opened):

- Drop footers and read-more links at the end, up to four blocks. Never remove the last block that remains, or one that holds an image or video.
- Drop "Related" link lists and inline "Read: …" lines. Lists under their own heading, such as References or Further reading, stay.
- Drop clutter lines ("Share", "Advertisement"), empty blocks, and pull quotes that repeat a paragraph.
- Drop blocks by class name: share bars, related posts, recipe-card controls.
- Show embedded tweets and Reddit posts as link cards that keep the post's own words.
- **Learn each feed's repeated blocks.** At ingest, the app compares a feed's articles with each other. Any block that appears in all of them, such as a donate box or a disclaimer, is stored as a fingerprint for that feed and hidden when an article is read. Headings never count, so a recipe blog's "Ingredients" heading survives.

### 4. Design for rollback

Every cleanup rule runs when an article is read, and the stored article is never rewritten:

- If a rule turns out to remove too much, switching it off repairs every past article at once. No data migration, no backfill.
- Repeated blocks are stored as fingerprints, not deleted, for the same reason.
- The only schema change adds one column.

### 5. Independent review before calling it done

When the methods were built, two fresh reviewers read the whole change: one for security, one for correctness. Neither had seen the work in progress.

**The main security finding was algorithmic.**

- Deeply nested HTML made two of the new passes do quadratic work.
- A feed with 3,000 nested list items stalled ingestion for **36 seconds**, so any feed URL a user adds could slow the server.
- **The fix:**
    - a nesting guard: past 40 levels the code falls back to plain text and shows the article as stored;
    - a length cap on one check.
- That brought ingestion to **14 ms** and the article cleanup to **11 ms**.

**The correctness findings were rules that removed too much:**

- "tap Share" inside a how-to step was being treated as a share button;
- an author's closing paragraph of links ("Download the paper and the dataset.") was removed as a link list;
- a recipe blog's section headings were being learned as repeated boilerplate;
- short but complete blog posts were being called teasers.

Each fix started with a test that reproduced the problem and failed. Then the whole suite (about 3,100 tests) had to pass. After that, the 109-feed review was run again.

## Results

The same 109 live feeds and the same rubric, before and after:

| Measure                                                                   | Before                            | After             |
| ------------------------------------------------------------------------- | --------------------------------- | ----------------- |
| Good summaries                                                            | 83% (start) → 87% (earlier fixes) | **91%**           |
| Articles that read well (clean full article, or correctly flagged teaser) | 63%                               | **73%**           |
| Full articles, clean                                                      | 5%                                | **10%** (doubled) |
| Full articles with clutter                                                | 21%                               | 15%               |
| Teaser flag wrong                                                         | 11%                               | 8%                |

Examples from individual feeds:

| Example                                                                                                                  | Before                | After                          |
| ------------------------------------------------------------------------------------------------------------------------ | --------------------- | ------------------------------ |
| Summaries on a gaming news feed                                                                                          | 9/25 good             | 25/25 good                     |
| Summaries on an art blog that repeats a membership promo                                                                 | 0/10 good             | 10/10 good                     |
| Summaries on a world-news feed                                                                                           | 29/40 good            | 39/40 good                     |
| Articles on a literary blog, a business magazine and a developer blog (each had a donate box or footer in every article) | cluttered             | clean                          |
| Science and design feeds sending teasers marked as full                                                                  | no way on to the site | correct "Read the rest" button |

No feed got worse in a way that held up on a second look. The few dips were down to different articles being sampled in the two runs.

## Round 2: generic fixes, gated item by item

The review above samples three articles per feed. That is good for a headline number but too coarse to catch one rule quietly damaging a few articles. So the second round began with a stricter check, and each new rule had to pass it before it was kept.

### A regression gate over a frozen corpus

- **A frozen copy of the real input.** A capture script saved the 109 feeds and about 2,300 of their article pages to a local folder. It is kept out of version control because it is third-party content. Every comparison runs on the same bytes, so a difference can only come from the code.
- **Render as the reader sees it.** A render script runs the production functions on every item (2,516 in total): the summary rules, the page-summary fallback and the article cleanup. Two renders of unchanged code gave zero differences, which proved the render is deterministic.
- **Diff item by item.** A diff script compares two renders. For each changed item it reports the summary, the teaser flag and the article body, the words that changed, and how much text and how many images the article lost.
- **Blind A/B grading.** For each changed item an AI grader sees the before and after versions, unlabelled and in random order, and picks the better one or "same". Every "worse" verdict goes to a second blind grader, and only a verdict both graders agree on counts.
- **Pass rules, fixed in advance:**
    - no confirmed lost content;
    - no confirmed wrong teaser flag;
    - at most 2% of changed items worse;
    - more items better than worse.
- **Fail twice and the method is dropped.** After a first failure a method could be tightened once, with a general rule and a test that reproduces the failure. If it failed again, it was dropped.
- **Diagnose before building.** Each planned method was first measured against the corpus. A method that would change almost nothing was dropped without being built.

### What was kept

| Method                                                                                                      | Items changed | Better | Same  | Worse | Outcome                                                       |
| ----------------------------------------------------------------------------------------------------------- | ------------- | ------ | ----- | ----- | ------------------------------------------------------------- |
| Remove buttons and small sign-up forms (first attempt)                                                      | 30            | 23     | 5     | 2     | **Failed**: a recipe blog's FAQ questions live inside buttons |
| … tightened: a button that opens a section keeps its text                                                   | 22            | 17     | 5     | 0     | Kept                                                          |
| "[…]" in mid-sentence marks a cut; an intro line ending in ":" ends in "…"                                  | 17            | 17     | 0     | 0     | Kept                                                          |
| Never use a page description that only repeats the headline                                                 | 1             | 1      | 0     | 0     | Kept                                                          |
| Trim link-heavy blocks at an article's start and end (site menus, contents lists, "Subscribe here: …" rows) | 11            | 11     | 0     | 0     | Kept                                                          |
| **Whole round, original vs final**                                                                          | **48**        | **42** | **5** | **0** |                                                               |

The first failure is the reason the gate exists. The same form-and-button rule would have passed the sampled review, because no sampled article had an FAQ.

### What was dropped, and why

Five of the planned methods never shipped. The corpus showed they had little or nothing to fix:

- **A rule for feeds that send the full article twice:** no feed in the corpus did this in the length range the rule targeted. A longer-article rule already covers the rest.
- **More fallback sources for empty summaries:** every remaining empty summary was a site tagline, a byline or a blocked page. None was a parsing miss.
- **Matching repeated blocks by similarity:** no clusters of near-identical footers. The footers that do repeat are identical and already caught.
- **Articles made only of links:** one item, and the only rule that caught it would have fitted one site.
- **Keeping more structure (headings, tables, code):** it was already kept. The "flattened" text in the first review came from the review's own plain-text dump.

### Independent review, again

A security reviewer and a code reviewer read the round separately. Neither found a security hole. The code review did find content-loss bugs that the gate had missed:

- **An article could vanish entirely.** When the HTML sanitizer library unwraps a tag, it doesn't count the tag's text toward the parent element. So a whole article inside a share-button container weighed zero characters and was dropped as a share bar.
- **"Read more […]" leaked into summaries,** because the order of two cleanup steps had changed.
- **Galleries and a link post's subject line were trimmed** by the link-heavy rule ("A great essay _by_ Jane Doe _via_ Bob").
- **The gate couldn't see lost images.** It measured lost words, and a removed gallery loses none.

Each fix started with a failing test. The gate itself now counts images. A first fix to the link rule was too strict and brought back site menus. It was caught on the corpus and split into two rules: a paragraph has to be just a label and links, while a list or container is judged by how much of its text is links. After the fixes the final render matches the gated one on every item.

### Where the app stands after round 2

After round 2 the sampled review was run again: the same rubric over all 109 feeds, graded from the frozen corpus rendered with the final code.

| Measure                    | After round 1 | After round 2            |
| -------------------------- | ------------- | ------------------------ |
| Good summaries             | 91%           | **94%** (2,363 of 2,516) |
| Articles that read well    | 73%           | **79%**                  |
| Full articles, clean       | 10%           | **17%**                  |
| Full articles with clutter | 15%           | **10%**                  |
| Teaser flag wrong          | 8%            | 8%                       |

These are where the app stood after round 2, not what round 2 added. The two reviews sampled different articles on different days, with different graders. Round 2 changed only 48 items in 15 feeds, and its 18 summary changes account for at most 0.7 of the 3-point summary gain. Most of the movement on feeds round 2 never touched is sampling noise. Round 2's own effect is the gate table above. The feeds it changed show it plainly: a magazine whose articles ended in "Subscribe here" link rows went from 63 to 85 out of 100, and a finance blog whose summaries stopped mid-sentence went from 48 to 84.

## Round 3: the same gate finds more work

Round 2 ended by saying the generic rules had run out of measurable work. A third look at the corpus proved that wrong. This time it was sorted by kind of problem instead of feed by feed, and it found five more fixes that work for any feed. Each went through the same gate with the same pass rules. Four were kept; one passed the gate and was dropped later.

### What was kept

| Method                                                                                                              | Items changed | Better  | Same  | Worse |
| ------------------------------------------------------------------------------------------------------------------- | ------------- | ------- | ----- | ----- |
| Drop "The post … appeared first on …" sign-offs, also when sent as loose lines, with the member pleas glued to them | 40            | 31      | 9     | 0     |
| Drop "Related Content" runs of one-link lines                                                                       | 15            | 15      | 0     | 0     |
| Lead a link-only article (a lone "Comments" link) with its summary                                                  | 36            | 36      | 0     | 0     |
| Fill an empty summary from the article page's first real paragraph                                                  | 63            | 63      | 0     | 0     |
| **Whole round**                                                                                                     | **154**       | **145** | **9** | **0** |

The four fixes change different items, so the whole round is their sum, with every item graded. A final re-render matches it item for item. All 63 new summaries were also read by hand.

### Independent review, a third time

A security reviewer and a code reviewer again read the round separately. They found problems the gate can't see, because the corpus doesn't contain the inputs that trigger them:

- **One hostile article could freeze the API.** The related-links rule removed blocks one at a time. An article of 40,000 tiny "Related:" runs took 17 s of the main thread on every read. It now removes them in one pass, in 219 ms.
- **A page could be re-read forever.** On a page whose description equals its first paragraph, two items handed the site's tagline back and forth, and every pass fetched the page again for a week. The feed now remembers its site-wide texts, and an item is read again at most once.
- **Parsing a page could take 200 ms.** A page nested just under the depth limit stayed slow. Reading now stops after 10 ms; the slowest real page in the corpus takes 4 ms.

Each fix started with a failing test. One fix was itself caught by the gate: Skipping hidden elements dropped Sportsnet's articles, which React sends inside a hidden `<div>` until a script shows them, and the re-render showed the loss before it shipped. After the fixes, the final render matches the gated one on every item.

### What was dropped: a fix the gate passed

The fifth fix trusted whole articles that a feed sends only as descriptions (A List Apart, Atlas Obscura, DEV, Fast Company, GameSpot, MacRumors). Those items had all been flagged as teasers. The fix passed its gate: 112 flags changed, 112 better. The code review also tightened it, so a feed of one-paragraph abstracts (arXiv) wouldn't qualify.

A regression check after the reviews compared each fix with what readers actually get, not with the render. It found the gate's "before" was wrong for this fix. Since an earlier feature, opening an item flagged as a teaser already reads the article from its page. Marked full, the item shows the feed's description instead.

Running that extractor on the captured pages and blind-grading the two versions showed:

- **A List Apart, DEV and MacRumors:** the same content either way;
- **Atlas Obscura:** in 13 of the 17 place entries that differ, the page version was better. The description lacks the "Know Before You Go" visiting section and the photo captions;
- **Fast Company and GameSpot:** their pages refuse the app, so the fix helped there.

By the gate's own rule (no confirmed lost content) the fix failed, and it was reverted. The lesson: a gate only judges against the "before" it models. The render modelled the feed's own text, not the page read the app adds on top.

The same check found nothing else. Every summary the round changed was empty before, and every removed piece of text is site furniture. No stored item changes on the first fetch after deploy. Feed parsing and article reads cost 4–6% more time.

### Where the app stands after round 3

| Measure                    | After round 2 | After round 3              |
| -------------------------- | ------------- | -------------------------- |
| Good summaries             | 93.9%         | **96.1%** (2,417 of 2,516) |
| Articles that read well    | 79%           | **83%**                    |
| Full articles, clean       | 17%           | **20%**                    |
| Full articles with clutter | 10%           | **7%**                     |
| Teaser flag wrong          | 8%            | 8%                         |
| Broken or empty            | 3%            | **2%**                     |

This comparison is cleaner than round 2's. Both reviews graded the same frozen corpus, the same 327 sampled articles and the same rubric; only the grader runs differ. The 99 feeds that round 3 didn't touch show the graders' noise: 96.9% vs 96.7% good summaries, 83% vs 85% readable. The 10 feeds it touched went from 65% to 90% good summaries, and from 37% to 73% readable articles.

The review renders each feed's own text, so it counts the dropped fix's feeds as wrongly flagged teasers. In the app, four of them (A List Apart, Atlas Obscura, DEV, MacRumors) show those articles whole, read from their pages.

## Round 4: notices, a title-only bug, the page read, the feeds' sign-offs and what the feed gives

Round 4 started from a fresh capture of the same 109 feeds, taken on 18 December: 2,497 items, 1,135 of them new. Every fix was gated on both corpora, the frozen 17 December copy and the fresh one. The round also measured the page read, which loaded a teaser's whole article from its page when the reader opened it, and then removed it. With previews now most of what the reader shows, a fix dropped the line many feeds add to the end of every item. A last check asked whether the reader shows what each feed sends, as it is, and fixed how whole articles are labelled.

### What was kept

| Fix                                                                                                                                                                      | Items changed | Better  | Same   | Worse              |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------- | ------- | ------ | ------------------ |
| Drop notices that open a summary: spoiler warnings, a closed live blog's line, newsletter labels and intros, "UPDATE:", a byline up to its date, an italic editor's note | 26            | 22      | 4      | 0                  |
| Nature: a summary that only repeated the title after a date line now shows a real sentence                                                                               | 3             | 3       | 0      | 0                  |
| Drop the line a feed adds to the end of every item: a link back to the article, a "published on <site>" note, an unlinked "more…", closing "label: link" and count lines | 324           | 263     | 57     | 0 (2 before a fix) |
| Judge an article sent only as the feed's description by that description: whole when long, not cut and not ending in "read more"                                         | 191           | 191     | 0      | 0 (1 misread)      |
| In a feed that marks every preview's cut with "…", an item without the mark is whole: the feed's pattern no longer overrides it                                          | 7             | 7       | 0      | 0                  |
| Drop a byline at the start that names the author the reader shows above the article, and a journal's dateline                                                            | 99            | 89      | 10     | 0 (9 misread)      |
| **Whole round, both corpora**                                                                                                                                            | **650**       | **575** | **71** | **0**              |

The fixes changed 628 different items; 22 were changed by two of them. Every other item, 4,385 of 5,013, renders byte for byte the same. Graded on their own, the changed summaries went from 17 good to 27 good out of 29, and none went from good to bad. All of them were also read by hand, and so was every line the sign-off, byline and dateline rules remove. Those rules changed article text only, and the two label fixes changed only labels.

### What the gate caught

Each kept fix failed a gate at least once before it passed, and each failure became a general rule with a test:

- **Nature:** once the title-only summary was empty, the page step filled it with the page's "Nature - <title>". A page description that is only the title with a site name around it is now rejected.
- **Variety:** a closing quote after a comma counted as a sentence end, so a summary was cut at “Timberlake,”.
- **Literary Hub and Nomadic Matt:** WordPress sends the description as plain text, which loses the italics that mark an editor's note. The rule now checks the content's opening note.
- **The Verge:** the note came after a captioned picture, so the rule now looks past one.
- **MIT Technology Review:** one tightening quietly cut the first lines of its summaries. Reading every changed summary again after each change caught it.
- **Mongabay:** one preview's sign-off was run straight into its photo credit with no space ("…Associated PressThis article was originally published on Mongabay"). The rule took the site link and left "This article was originally published on" hanging. It now takes the sign-off when it's stuck to the last word, and never takes a loose link that ends a sentence of loose text. The two affected items were read again after the fix; every other item renders as graded.
- **Inside Climate News:** a grader called 9 byline removals worse, because the gate showed only the article body. The reader shows the author above it, so the byline repeated it, and a second grader shown that line called all 9 better. The rule was still narrowed: a byline now goes only when it names that author, so a feed with no author, or another one, keeps its only credit.

### What was dropped: image credits and screen-reader labels

While the page read was still in place, a fourth fix removed photo credits and screen-reader-only labels from a page before extracting the article. They clutter 21 of 131 sampled page articles. It failed its gate twice:

- **First gate:** 275 articles changed and 166 were better, but PC Gamer lost half an article. Its charts are drawn in CSS, and their only text is a table for screen readers. The fix was tightened to short labels.
- **Second gate:** 260 changed and 173 were better, but 19 were worse:
    - Nintendo Life puts its credit inside the picture's caption, and removing it made the extractor drop the picture too (13 articles);
    - Minimalist Baker's recipe times lost the word "minutes", which the page shows only to screen readers (4 articles).

By the plan's rule, a fix that fails twice is dropped. The lesson: the same class name is clutter on one site and the anchor that keeps a picture on another.

### Independent review, a fourth time

A security reviewer and a code reviewer again read the round separately, and again found what the corpus can't contain:

- **One crafted feed could freeze the API.** The note rule rescanned the summary from the top after each note it removed. 2,000 captioned pictures followed by 2,000 italic "newsletter" lines held the main thread for 14 s, and the time grew four times with each doubling. It now makes one pass: 109 ms.
- **Very deep HTML crashed the note check.** 50,000 nested `<div>`s overflowed the stack and dropped the item. It now stops at the nesting limit the rest of the summary code uses.
- **Two patterns ate real sentences.** "This article contains details about the new pricing…" read as a spoiler notice. "Written by our CTO, this post explains the outage. On Dec. 11, 2026…" read as a byline up to its date. Both are narrowed.

Each fix started with a failing test. The corpus re-render then caught a mistake in one fix: narrowing the spoiler pattern had lost Variety's "SPOILER ALERT:" prefix, and two Variety summaries got their notice back. After the fixes, both corpora render exactly as gated.

### Removing the page read

Since FRR-106, opening a teaser downloaded the article's page and showed the article pulled out of it. Side-by-side screenshots showed what came with it: a lead photo lost, "Take our Gratitude Test" links shown twice, and on one site about 15 job listings longer than the article. So the page read was removed: a teaser now shows the feed's own text, labelled as a teaser, with a "Read the rest" button. This also removed a round-4 fix that only applied to page articles: opening Hacker News discussion pages without their replies.

### A new measure: clutter-free reading

Success means the reader shows nothing but the story, whether that's a whole article or a preview. Rounds 2 and 3 asked whether an article was whole and clean, and counted a correctly labelled teaser as good without checking it for clutter. Round 4's feed-by-feed review asks the success question directly. One line of site furniture makes an article cluttered: a credit, a sign-up line, a related-links list. Whether the teaser label is right is graded separately.

Both versions of the same 327 sampled articles were graded this way. 179 of them came from a page when the page read was in place:

|                           | With the page read | Without it | No sign-offs | What the feed gives (ships) |
| ------------------------- | ------------------ | ---------- | ------------ | --------------------------- |
| **Clutter-free articles** | 133 (41%)          | 225 (69%)  | 238 (73%)    | **243 (74%)**               |
| Articles with clutter     | 183 (56%)          | 92 (28%)   | 79 (24%)     | 74 (23%)                    |
| Articles empty            | 11 (3%)            | 10 (3%)    | 10 (3%)      | 10 (3%)                     |
| Shown as whole articles   | 267 (82%)          | 88 (27%)   | 88 (27%)     | 104 (32%)                   |
| … of them with clutter    | 172 (64%)          | 55 (62%)   | 55 (62%)     | 58 (56%)                    |

Removing the page read raised clutter-free reading from 41% to 69%. Previews turned out to be the cleanest thing the reader shows: 80% were clutter-free, against 38% of whole articles. The gate confirmed the removal touches nothing else: both corpora render byte for byte as before, and every summary result above stands.

### Dropping the feeds' sign-offs

The last clutter in many previews was one line the feed adds to every item: "from Minimalist Baker →", "published with love on CSS-Tricks… get the newsletter", a bare "more…", "This article was originally published on Mongabay", MacRumors' "Related Forum:" lines, Hacker News' "Points:" and "# Comments:". These lines link back to the article or the site, or label a link or a count, so general rules can find them without a rule for any one site. They only look at the end of the text, and never remove a picture or empty an article.

Dropping them raised clutter-free reading from 69% to 73%, and clean previews from 80% to 86%. CSS-Tricks, Minimalist Baker and MacRumors now score 100, 9to5Mac went from 46 to 96 and Mongabay from 48 to 82.

### Using what the feed gives

A last check asked a stricter question of all 2,497 fresh items: does the reader show what the feed sent, as it is? Nothing added from the article's page, none of the story taken away, and labelled as what it is, a whole article or a preview. None of the story is lost: every large removal was read by hand, and all of it was furniture. But 31 of the 317 sampled labels were wrong, and most came from two rules:

- **The whole-or-preview check measured only the item's content.** Feeds that send whole articles as descriptions, A List Apart, Atlas Obscura, DEV Community, Fast Company, GameSpot, MacRumors and Simon Willison's Weblog, were always labelled previews, even at 30,000 characters. Such an item is now judged on its description.
- **A round-1 rule labelled a borderline item a preview when most of its feed's items were previews.** That overrode Mongabay, which marks every preview's cut with "…": its short articles without the mark were whole. The rule now leaves such a feed alone.

A third change drops a byline at the start that names the author the reader already shows above the article (Inside Climate News), and Nature's "Published online: …; doi:" line. Together they raised clutter-free reading from 73% to 74% and the right labels from 90% to 94%. Nature went from 49 to 99 and Inside Climate News from 40 to 73.

Two suggestions did not ship. A rule for picture credits ("(Image credit: …)") was dropped: each of the 175 credit lines in the two corpora credits a picture the reader shows, and on Dezeen the rule took a picture with its caption. And the reader still puts a summary in front of an article with no text, which for 109 articles comes from the page rather than the feed. Showing only the feed's text would leave 65 of them empty, and telling the two apart needs a database change, so that is the owner's call.

### Previews and whole articles, or whole articles for everything?

The page read answered a fair question: wouldn't readers rather have the whole article every time? The same 327 sampled articles, graded both ways, say no:

|                                | Whole articles for everything (the page read) | Previews and whole articles as the feed sends them (ships) |
| ------------------------------ | --------------------------------------------- | ---------------------------------------------------------- |
| **Clutter-free articles**      | 133 (41%)                                     | **243 (74%)**                                              |
| Articles with clutter          | 183 (56%)                                     | 74 (23%)                                                   |
| Shown as a whole article       | 267 (82%)                                     | 104 (32%)                                                  |
| … of them clutter-free         | 92 (34%)                                      | 46 (44%)                                                   |
| Previews that are clutter-free | 41 of 60 (68%)                                | 197 of 223 (88%)                                           |

- **Whole articles from a page bring the page with them.** The page read showed the whole story 82% of the time, but two thirds of those came with the site's furniture: related links, sign-up boxes, photo credits, and on one site job listings longer than the article.
- **Previews are the cleanest thing the reader shows.** A publisher's preview is usually just the dek or the opening paragraph, so 88% carry nothing but the story. The page read still showed 60 previews, for pages it couldn't load.
- **Whole articles from the feed are the weak spot.** Only 44% are clean, because feeds that send the full article often send the site's furniture with it. Most of what's left needs a rule for one site at a time.

The trade-off is real: the page read kept more of each story in the app, 82% whole against 32%. But measured by what success means here, clutter-free reading, previews and whole articles as the feed sends them win: 74% against 41%.

### Where the app stands after round 4

| Measure                                           | After round 3 | After round 4     |
| ------------------------------------------------- | ------------- | ----------------- |
| Good summaries, frozen corpus (2,516)             | 96.1%         | **96.2%** (2,420) |
| Good summaries, fresh corpus (2,497)              | 96.0%         | **96.2%** (2,403) |
| Clutter-free articles, fresh corpus (327 sampled) | 41%           | **74%**           |
| Changed items graded worse                        | 0 of 154      | **0 of 628**      |

After round 3 the app still had the page read. Round 4 removed it, which is most of the article gain (41% → 69%). Dropping the feeds' sign-offs added most of the rest (→ 73%), and dropping repeated bylines and datelines the last point (→ 74%). The summary gains are small because round 4 aimed at a narrow problem: notices in front of an otherwise good summary. More than half of the changed summaries (17 of 29) were already graded good on their own; they lost the notice in front. The full feed-by-feed results, best to worst, are in [the by-feed report](2026-12-feed-quality-by-feed.md).

## What's left, and why

Round 4's review found 26% of the sampled articles not clutter-free: 74 with clutter and 10 empty. The causes fall into six groups:

- **Site chrome in whole articles.** 58 of the 104 whole articles carry some: related lists, newsletter intros, photo credits, sponsor reads, author bios. They don't repeat exactly, so the repeated-block method can't see them, and removing credits by class name cost pictures elsewhere (round 4).
- **Credits and promo lines on previews.** 16 of the 223 previews still carry one: NPR's "(Image credit: …)", a Guardian sign-up line, NASA's "Written by …". Round 4 dropped the sign-offs that link back to the article or the site, and bylines that repeat the author shown above the article. A credit line stays, because it credits a picture the reader shows; a promo line is hard for a general rule to tell from the article's own text.
- **Feeds that send only titles, and pages that block fetches.** No cleanup can add text that isn't there; the "open original" button is the honest answer.
- **Wrong teaser labels** (18 of 317, down from 31). The text is clean but the label isn't. A short post whose feed sends the same text as content and description looks like a teaser (Nintendo Life, Simon Willison, MacRumors), and a feed's intro ending "Let's take a closer look." looks whole.
- **Page text in front of an empty article.** For 109 articles whose feed sends no body text, the summary the reader shows in front came from the article's page. Showing only what the feed sent would leave 65 of them empty, and needs the summary's source stored with the item.
- **Feeds that send the full article twice,** once as the summary and once as the content. The corpus showed this to be rare.

Most of what's left in whole articles needs a rule for one site at a time, and the project deliberately stops there.

## Resume bullets

- Raised feed-summary quality from 83% to 96% and more than tripled clean article rendering in an RSS reader, using rule-based text cleaning with no AI. Measured on 2,500+ summaries from 109 live feeds.
- Designed article cleanup that runs when an article is read, with per-feed repeated-block fingerprinting, so any rule can be rolled back instantly without migrating data.
- Found and fixed quadratic-time paths that let one hostile feed stall the API: HTML parsing (36 s → 14 ms) and, caught by an independent security review before release, editor's-note skipping (14 s → 109 ms).
- Built a feed-quality evaluation harness (rubric, real-world fixtures, parallel graders) that turned "looks cleaner" into tracked metrics, and used it to drop a feature that didn't earn its cost.
- Built a regression gate for text cleanup: a frozen corpus of 2,516 real articles, deterministic renders, item-by-item diffs and blind A/B grading with second-grader confirmation. It caught a rule that deleted FAQ questions before it shipped, and dropped five planned methods that had no measurable benefit. A third round shipped 154 changed articles with none confirmed worse, and a check against the live reading path caught and dropped a fix the gate had passed.
- Ran the regression gate on two captures of 2,500 real items each: round 4 shipped 628 changed items with none graded worse. The gate sent two rules back for a fix, and rejected two more: one improved 173 articles but silently removed pictures from 13, and one would have stripped photographers' credits from pictures readers see.
- Settled "whole articles or previews?" with data: graded 327 articles both ways and found whole articles pulled from each page only 34% clutter-free, against 88% for the feed's own previews. Showing what each feed sends, previews and whole articles, reads clutter-free 74% of the time against 41% for whole articles everywhere, though whole stories drop from 82% of items to 32%.
- Defined success as clutter-free reading, not more whole articles, and built general rules toward it: dropping the lines feeds add to every item took clutter-free reading from 69% to 74%, and judging each feed by what it actually sends raised correct whole-or-preview labels from 90% to 94%.
