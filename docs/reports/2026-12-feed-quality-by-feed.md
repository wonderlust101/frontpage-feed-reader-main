# Feed quality by feed: after round 4

**What was reviewed:**

- All 109 sample feeds, from a fresh copy captured on 18 December 2026: 2,497 items, 1,135 of them new since the 17 December copy the gate used in rounds 1–3.
- Rendered by the round-4 code (PR into `development`, branch `feat/FRR-105-round4`).
- Every summary (2,497) and 327 articles, three per feed: the first, middle and last item.
- AI reviewers graded them blind.

**Success means clutter-free reading.** What the reader shows must carry nothing but the story, whether it's a whole article or a preview. One line of site furniture makes an article cluttered: a credit, a sign-up line, a related-links list. Whether the teaser label is right is graded separately.

Rounds 2 and 3 asked something else: is the article whole and clean? They counted a correctly labelled teaser as good without checking it for clutter. So this review's article numbers can't be compared with theirs.

**Articles are graded as the reader shows them.** Round 4 removed the page read, so opening a teaser no longer downloads the article from its page (FRR-106). A teaser shows the feed's own text, with a "Read the rest" button. 179 of the 327 sampled articles used to come from a page. Both versions were graded, and the comparison is below.

**Reading the round-4 comparison.** Round 4 changed 20 of the 2,497 items, all of them summaries. The other 2,477 render byte for byte the same. So "before round 4" is this same review, with the 20 changed summaries graded again in their old form. None of the 327 sampled articles changed.

**Scores.** A feed's score is the average of its share of good summaries and its share of clutter-free articles.

## Headline

|                                      | Before round 4        | After round 4             |
| ------------------------------------ | --------------------- | ------------------------- |
| Good summaries                       | 2,396 / 2,497 (96.0%) | **2,403 / 2,497 (96.2%)** |
| **Clutter-free articles**            | 225 / 327 (69%)       | **225 / 327 (69%)**       |
| … previews                           | 192 / 239 (80%)       | 192 / 239 (80%)           |
| … whole articles                     | 33 / 88 (38%)         | 33 / 88 (38%)             |
| Articles with clutter                | 92 (28%)              | 92 (28%)                  |
| Articles empty                       | 10 (3%)               | 10 (3%)                   |
| Teaser label right (non-empty items) | 286 / 317 (90%)       | 286 / 317 (90%)           |

Round 4 changed only summaries. Five feeds scored higher and none lower: MIT Technology Review 57 → 67, Nomadic Matt 40 → 50, Literary Hub 57 → 62, Fast Company 81 → 83, Nature 48 → 49. Six more feeds changed without a score change: their summaries were already graded good and lost a notice in front (Deadline, Variety, The Guardian, The Guardian Economics, The Guardian Environment, NASA).

Of the 109 feeds, 49 score 100, 23 score 80–99, 12 score 60–79 and 25 score under 60.

## With and without the page read

The same 327 articles, graded both ways:

|                                      | With the page read | Without it (ships) |
| ------------------------------------ | ------------------ | ------------------ |
| **Clutter-free articles**            | 133 (41%)          | **225 (69%)**      |
| Articles with clutter                | 183 (56%)          | 92 (28%)           |
| Articles empty                       | 11 (3%)            | 10 (3%)            |
| Shown as whole articles              | 267 (82%)          | 88 (27%)           |
| … of them with clutter               | 172 (64%)          | 55 (62%)           |
| Teaser label right (non-empty items) | 291 / 316 (92%)    | 286 / 317 (90%)    |

- **Removing the page read raised clutter-free reading from 41% to 69%.** The page read showed whole articles for 82% of items, but 64% of those carried the page's furniture: photo credits, related links, sign-up lines, and on some sites job listings longer than the article.
- **Previews are the cleanest thing the reader shows.** 80% of them are clutter-free, against 38% of whole articles. A publisher's own feed preview is usually just the dek or opening paragraph.
- **44 feeds score higher without the page read and 4 lower.** The four lower ones put a sign-off line on their own previews: Minimalist Baker's "from Minimalist Baker →", CSS-Tricks' "published with love on CSS-Tricks… get the newsletter", 9to5Mac's "more…", and Hacker News' bare "Comments" link.

## Regression check

Round 4's question was not only "what got better?" but "did anything get worse?". Six checks, from broadest to narrowest:

1. **Nothing else moved.** Each corpus was rendered before and after, and every item compared field by field: summary, article HTML and teaser flag. Only 20 of the 2,497 fresh items changed, and only 9 of the 2,516 frozen items, all of them summaries. Every other item is byte for byte the same.
2. **Removing the page read changed no feed text.** Both corpora render byte for byte as they did before it was removed: 0 of 5,013 items changed. It changes only what the reader shows when a teaser is opened.
3. **Every changed item was graded blind, old against new.** Fresh: 18 better, 2 same, **0 worse**. Frozen: 7 better, 2 same, **0 worse**. The graders didn't know which version was new, and any "worse" went to a second grader.
4. **Every changed summary was graded on its own as well.** Fresh: good 12 → 19 of 20. Frozen: good 5 → 8 of 9. On both corpora, no summary went from good to bad. The one still not good is a Nature author correction: it was the title repeated, and now names the paper it corrects. That's still not a summary.
5. **Every changed summary was read by hand.**
6. **The tests.** All 1,500 backend tests pass, including the fixes from the independent reviews. The fixture snapshot of real feeds changed in exactly one line: the intended Nature summary.

The article grades were also checked by hand. Every cluttered or empty grade was read with its reason, and two were corrected. A Marginalian list post graded empty is the story itself. PC Gamer's only "clutter" was the app's own card for an embedded Reddit post. Five random clean previews were confirmed clean.

Before the page read was removed, the same gate also dropped a fix for page articles. Removing photo credits and screen-reader labels before extraction improved 173 page articles. But it also lost images on 13 Nintendo Life articles, the word "minutes" from 4 recipe times, and the only text of a CSS chart on PC Gamer. It failed twice, so it was dropped.

---

## 1. Best cases: why they're good

- **49 feeds score 100:** every summary is good and all three sampled articles are clutter-free. They include Ars Technica, BBC News, The Guardian, The New York Times, Quanta Magazine, TechCrunch, The Verge, The Washington Post and WIRED. The full list is in the table below.
- **Most of them send clean previews.** 58 of the 64 feeds whose three sampled articles are all clutter-free show previews: a dek or an opening paragraph, with nothing around it. Only six show clean whole articles: ComingSoon, freeCodeCamp, Grist, Smashing Magazine, The Marginalian and Vercel Blog.
- **Round 4's fixes:** notices no longer open summaries:
    - spoiler warnings: Deadline, Variety;
    - "UPDATE:": Deadline;
    - a closed live blog's "Full report:" line: The Guardian;
    - newsletter labels and intros: MIT Technology Review's "This is today's edition of The Download…", Fast Company's "Welcome to AI Decoded…", The Guardian's "In today's newsletter:";
    - disclaimers and affiliate notices: Nomadic Matt;
    - "This first appeared in…": Literary Hub;
    - a byline up to its date: NASA's "Written by … Dec. 18, 2026".

    Nature's summaries that only repeated the title are replaced by a real sentence.

## 2. Worst cases: what's still bad, and why

The bottom ten: Investing.com 0, Hacker News Best 32, NASA 35, Hacker News 38, Inside Climate News 40, Afford Anything 45, The Guardian Economics 45, 9to5Mac 46, The Atlantic 46, Mongabay 48.

**Clutter in whole articles (55 of 88).** Feeds that send the whole article send their site's furniture with it:

- related lists: Budget Bytes, Carbon Brief, RecipeTin Eats, The Points Guy;
- newsletter intros and sign-ups: Fortune, MIT Technology Review, The Atlantic, The Pragmatic Engineer;
- photo credits: Android Authority, Design Milk, NPR Health;
- sponsor reads, promos and affiliate notices: Afford Anything, IGN, MarkTechPost, Nomadic Matt;
- author bios and bylines: NASA, Open Culture.

**Clutter in previews (37 of 239).** Most of it is one line the feed adds to every preview:

- a sign-off naming the site: Minimalist Baker's "from Minimalist Baker →", Mongabay's "This article was originally published on Mongabay", CSS-Tricks' "published with love on CSS-Tricks";
- a bare "more…": 9to5Mac;
- a byline or dateline: Inside Climate News, Nature's "Published online: …; doi:";
- an image credit: NPR's "(Image credit: …)";
- link and points lines: Hacker News Best;
- promo and related lines: The Guardian Economics, The Guardian Sport, The Guardian Travel, MacRumors, GameSpot.

**Empty (10 articles).** Investing.com sends no text (3). Hacker News items are only a "Comments" link (3). Two UX Collective items, a Sportsnet video item and a Guardian photo gallery have no text.

**Wrong teaser labels (31 of 317).** The text is clean, but the label isn't:

- **26 whole articles are labelled previews**, so they show an unneeded "Read the rest" button. They come from A List Apart, Atlas Obscura, DEV Community, Fast Company, GameSpot and MacRumors, which send whole articles as descriptions, from short posts by Nintendo Life and Simon Willison, and from four single items elsewhere.
- **5 previews are labelled whole:** Nature's abstracts, NPR Health's one-line decks, and a PC Gamer intro without its list.

**Summaries that still fail (11 feeds under 90% good):**

- empty, because the feed sends nothing and the page gives nothing usable: Investing.com, Hacker News;
- site taglines and navigation: Hacker News Best (linked sites' taglines), NASA APOD, Sky Sports ("Football latest news & gossip");
- series blurbs repeated on every item: Inside Climate News, The New Yorker's Daily Cartoon, Nielsen Norman Group;
- promos and reader-tip lines: The Guardian Travel, Smashing Magazine.

**Most whole-article clutter needs a rule for one site.** That is out of scope by design: the app takes any feed, and a rule for one site breaks the day the site changes. The preview sign-offs may be different: many name the feed itself, which a general rule can check.

---

## 3. Every feed, best to worst

Format: **score**, good summaries out of summaries, and clutter-free articles out of the three sampled. "Round 4" names what round 4 changed in the feed: ▲ marks a higher score, and = means the score didn't change. "Labels" counts wrong teaser labels.

| #   | Feed                     | Score   | Good summaries | Clutter-free articles | Round 4                             | Notes                                                                                                                                                                                                      |
| --- | ------------------------ | ------- | -------------- | --------------------- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Al Jazeera               | **100** | 25/25          | 3/3                   | =                                   | No problems found.                                                                                                                                                                                         |
| 2   | Ars Technica             | **100** | 20/20          | 3/3                   | =                                   | No problems found.                                                                                                                                                                                         |
| 3   | Atlas Obscura            | **100** | 27/27          | 3/3                   | =                                   | Labels: 3 whole articles labelled a preview.                                                                                                                                                               |
| 4   | BBC Business             | **100** | 40/40          | 3/3                   | =                                   | No problems found.                                                                                                                                                                                         |
| 5   | BBC News                 | **100** | 22/22          | 3/3                   | =                                   | No problems found.                                                                                                                                                                                         |
| 6   | CBC News                 | **100** | 20/20          | 3/3                   | =                                   | No problems found.                                                                                                                                                                                         |
| 7   | ComingSoon               | **100** | 20/20          | 3/3                   | =                                   | No problems found.                                                                                                                                                                                         |
| 8   | Creative Bloq            | **100** | 25/25          | 3/3                   | =                                   | No problems found.                                                                                                                                                                                         |
| 9   | Deadline                 | **100** | 12/12          | 3/3                   | = · 2 summaries                     | Articles: Truncated excerpts ending in […].                                                                                                                                                                |
| 10  | Engadget                 | **100** | 20/20          | 3/3                   | =                                   | No problems found.                                                                                                                                                                                         |
| 11  | Entrepreneur             | **100** | 10/10          | 3/3                   | =                                   | No problems found.                                                                                                                                                                                         |
| 12  | ESPN                     | **100** | 37/37          | 3/3                   | =                                   | No problems found.                                                                                                                                                                                         |
| 13  | Eurogamer                | **100** | 40/40          | 3/3                   | =                                   | No problems found.                                                                                                                                                                                         |
| 14  | Figma Blog               | **100** | 40/40          | 3/3                   | =                                   | No problems found.                                                                                                                                                                                         |
| 15  | Financial Samurai        | **100** | 7/7            | 3/3                   | =                                   | Articles: Excerpts ending in […].                                                                                                                                                                          |
| 16  | freeCodeCamp             | **100** | 10/10          | 3/3                   | =                                   | No problems found.                                                                                                                                                                                         |
| 17  | Google AI                | **100** | 20/20          | 3/3                   | =                                   | No problems found.                                                                                                                                                                                         |
| 18  | Grist                    | **100** | 20/20          | 3/3                   | =                                   | No problems found.                                                                                                                                                                                         |
| 19  | Hugging Face Blog        | **100** | 40/40          | 3/3                   | =                                   | Articles: Decks/excerpts only.                                                                                                                                                                             |
| 20  | It's Nice That           | **100** | 20/20          | 3/3                   | =                                   | No problems found.                                                                                                                                                                                         |
| 21  | Kent C. Dodds            | **100** | 40/40          | 3/3                   | =                                   | No problems found.                                                                                                                                                                                         |
| 22  | Martin Fowler            | **100** | 30/30          | 3/3                   | =                                   | No problems found.                                                                                                                                                                                         |
| 23  | MDN Blog                 | **100** | 40/40          | 3/3                   | =                                   | No problems found.                                                                                                                                                                                         |
| 24  | Netlify Blog             | **100** | 30/30          | 3/3                   | =                                   | No problems found.                                                                                                                                                                                         |
| 25  | Nintendo Life            | **100** | 25/25          | 3/3                   | =                                   | Labels: 3 whole articles labelled a preview.                                                                                                                                                               |
| 26  | OpenAI                   | **100** | 40/40          | 3/3                   | =                                   | No problems found.                                                                                                                                                                                         |
| 27  | Phys.org                 | **100** | 30/30          | 3/3                   | =                                   | No problems found.                                                                                                                                                                                         |
| 28  | Psychology Today         | **100** | 30/30          | 3/3                   | =                                   | No problems found.                                                                                                                                                                                         |
| 29  | Quanta Magazine          | **100** | 5/5            | 3/3                   | =                                   | No problems found.                                                                                                                                                                                         |
| 30  | Rock Paper Shotgun       | **100** | 40/40          | 3/3                   | =                                   | No problems found.                                                                                                                                                                                         |
| 31  | Rolling Stone            | **100** | 10/10          | 3/3                   | =                                   | No problems found.                                                                                                                                                                                         |
| 32  | Science                  | **100** | 10/10          | 3/3                   | =                                   | No problems found.                                                                                                                                                                                         |
| 33  | ScienceDaily             | **100** | 40/40          | 3/3                   | =                                   | No problems found.                                                                                                                                                                                         |
| 34  | Sidebar.io               | **100** | 20/20          | 3/3                   | =                                   | No problems found.                                                                                                                                                                                         |
| 35  | Simon Willison's Weblog  | **100** | 29/29          | 3/3                   | =                                   | Summaries: Some summaries start with a label or link text ('Tool: ...', 'My comment on Ask HN ...'). Labels: 2 whole articles labelled a preview.                                                          |
| 36  | Sky News                 | **100** | 10/10          | 3/3                   | =                                   | No problems found.                                                                                                                                                                                         |
| 37  | Smitten Kitchen          | **100** | 10/10          | 3/3                   | =                                   | No problems found.                                                                                                                                                                                         |
| 38  | TechCrunch               | **100** | 20/20          | 3/3                   | =                                   | No problems found.                                                                                                                                                                                         |
| 39  | The Guardian             | **100** | 40/40          | 3/3                   | = · 1 summary                       | No problems found.                                                                                                                                                                                         |
| 40  | The Hollywood Reporter   | **100** | 10/10          | 3/3                   | =                                   | No problems found.                                                                                                                                                                                         |
| 41  | The Marginalian          | **100** | 20/20          | 3/3                   | =                                   | No problems found.                                                                                                                                                                                         |
| 42  | The New York Times       | **100** | 40/40          | 3/3                   | =                                   | No problems found.                                                                                                                                                                                         |
| 43  | The Verge                | **100** | 10/10          | 3/3                   | =                                   | No problems found.                                                                                                                                                                                         |
| 44  | The Washington Post      | **100** | 16/16          | 3/3                   | =                                   | No problems found.                                                                                                                                                                                         |
| 45  | TVLine                   | **100** | 20/20          | 3/3                   | =                                   | No problems found.                                                                                                                                                                                         |
| 46  | Variety                  | **100** | 10/10          | 3/3                   | = · 4 summaries                     | Articles: Excerpts cut off with "[…]".                                                                                                                                                                     |
| 47  | Vercel Blog              | **100** | 40/40          | 3/3                   | =                                   | No problems found.                                                                                                                                                                                         |
| 48  | web.dev                  | **100** | 10/10          | 3/3                   | =                                   | No problems found.                                                                                                                                                                                         |
| 49  | WIRED                    | **100** | 40/40          | 3/3                   | =                                   | Articles: Deck-only previews.                                                                                                                                                                              |
| 50  | BBC Sport                | **99**  | 39/40          | 3/3                   | =                                   | Summaries: One summary ends mid-sentence on a comma ('...shootout victory over Andorra,').                                                                                                                 |
| 51  | CBS Sports               | **99**  | 35/36          | 3/3                   | =                                   | Summaries: Week 15 rankings summary just says "Early look at Week 15 rankings", repeating the headline.                                                                                                    |
| 52  | A List Apart             | **98**  | 19/20          | 3/3                   | =                                   | Summaries: One summary is just an epigraph quote ('Language is not merely...'). Articles: Third is a book excerpt. Labels: 2 whole articles labelled a preview.                                            |
| 53  | BBC Health               | **98**  | 38/40          | 3/3                   | =                                   | Summaries: Two items have no summary ('Should the police be responding to mental health c...').                                                                                                            |
| 54  | Bon Appétit              | **98**  | 29/30          | 3/3                   | =                                   | Summaries: One summary is cut off ('Whether you want to spend $40 or $400').                                                                                                                               |
| 55  | CNBC                     | **98**  | 29/30          | 3/3                   | =                                   | Summaries: One empty summary (UnitedHealth restructures PBM).                                                                                                                                              |
| 56  | Cointelegraph            | **98**  | 29/30          | 3/3                   | =                                   | Summaries: Generic tagline summary ("Need to know what happened in crypto today?").                                                                                                                        |
| 57  | Medical Xpress           | **98**  | 29/30          | 3/3                   | =                                   | Summaries: Summary of the computational-model story is an unrelated personal anecdote.                                                                                                                     |
| 58  | Stack Overflow Blog      | **98**  | 38/40          | 3/3                   | =                                   | Summaries: Stack Internal promo repeated: "Check out the new features and capabilities now available in Stack Internal".                                                                                   |
| 59  | Josh W. Comeau           | **96**  | 37/40          | 3/3                   | =                                   | Summaries: Some end with a Keep reading link label (e.g. Partial Keyframes).                                                                                                                               |
| 60  | Smashing Magazine        | **95**  | 36/40          | 3/3                   | =                                   | Summaries: Promo summaries: 'Meet our brand-new book...'; some carry tag or Vitaly-promo tails.                                                                                                            |
| 61  | The New Yorker           | **95**  | 36/40          | 3/3                   | =                                   | Summaries: Daily Cartoon items all share the tagline "A drawing that riffs on the latest news and happenings." Articles: Only one-line decks.                                                              |
| 62  | Financial Times          | **94**  | 8/9            | 3/3                   | =                                   | Summaries: Quiz item 'FTAV's big Xmas charts quiz' has the fragment 'Get plotto'. Articles: Deck only.                                                                                                     |
| 63  | CoinDesk                 | **93**  | 13/15          | 3/3                   | =                                   | Summaries: Empty summary on the Crypto for Advisors item and a date-only line ("Your day-ahead look for Dec. 17, 2026").                                                                                   |
| 64  | Sky Sports               | **90**  | 16/20          | 3/3                   | =                                   | Summaries: Page-sourced summaries are section blurbs: 'Football latest news & gossip'. Labels: 1 whole article labelled a preview.                                                                         |
| 65  | Colossal                 | **83**  | 10/10          | 2/3                   | =                                   | Articles: First ends with a recommended-reading line.                                                                                                                                                      |
| 66  | Fast Company             | **83**  | 19/19          | 2/3                   | ▲ 81 → 83 · 1 summary, 1 now good   | Articles: Wire byline at end of one article. Labels: 3 whole articles labelled a preview.                                                                                                                  |
| 67  | New Scientist            | **83**  | 10/10          | 2/3                   | =                                   | Articles: Advertisement/scroll interface text in one.                                                                                                                                                      |
| 68  | The GitHub Blog          | **83**  | 10/10          | 2/3                   | =                                   | Articles: Mostly clean; one podcast promo.                                                                                                                                                                 |
| 69  | PC Gamer                 | **82**  | 39/40          | 2/3                   | =                                   | Summaries: Joke or tease decks like 'Any dip for all those chips?'; one ends on a dangling dash. Articles: Deal list in one article. Labels: 1 preview labelled whole.                                     |
| 70  | Cloudflare Blog          | **81**  | 19/20          | 2/3                   | =                                   | Summaries: Varlock summary starts mid-sentence ("to bring structured schema validation..."). Articles: First ends with a legal disclaimer.                                                                 |
| 71  | The Guardian Sport       | **81**  | 38/40          | 2/3                   | =                                   | Summaries: Live/newsletter items carry promo furniture, e.g. "Sign up for The Spin \| Share your thoughts with Tanya." Articles: Newsletter prompt on live blog.                                           |
| 72  | Sportsnet                | **80**  | 37/40          | 2/3 (1 empty)         | =                                   | Summaries: Video highlight reels have no summary, e.g. "NBA Highlights (Dec. 17)". Articles: One item has no text. Labels: 1 whole article labelled a preview.                                             |
| 73  | The Guardian Environment | **79**  | 23/25          | 2/3 (1 empty)         | = · 1 summary                       | Summaries: Wildlife photo items repeat the tagline "This week's best wildlife photographs from around the world".                                                                                          |
| 74  | Fortune                  | **78**  | 9/10           | 2/3                   | =                                   | Summaries: Newsletter tagline instead of a summary: 'Also: All the news and watercooler chat from Fortune.'                                                                                                |
| 75  | The Guardian Travel      | **72**  | 17/22          | 2/3                   | =                                   | Summaries: Reader-tip promo appended, e.g. "Tell us about a trip to north Africa - the best tip wins a £200 holiday voucher".                                                                              |
| 76  | Android Authority        | **67**  | 40/40          | 1/3                   | =                                   | Articles: Credit line and deal link.                                                                                                                                                                       |
| 77  | DEV Community            | **67**  | 12/12          | 1/3                   | =                                   | Articles: Occasional byline/publisher lines. Labels: 3 whole articles labelled a preview.                                                                                                                  |
| 78  | GameSpot                 | **67**  | 15/15          | 1/3                   | =                                   | Articles: Contents list and link lists. Labels: 3 whole articles labelled a preview.                                                                                                                       |
| 79  | MacRumors                | **67**  | 20/20          | 1/3                   | =                                   | Articles: Related roundup/buyer's guide/forum lines. Labels: 3 whole articles labelled a preview.                                                                                                          |
| 80  | MIT Technology Review    | **67**  | 10/10          | 1/3                   | ▲ 57 → 67 · 2 summaries, 2 now good | Articles: Newsletter/podcast boilerplate.                                                                                                                                                                  |
| 81  | NPR                      | **67**  | 10/10          | 1/3                   | =                                   | Articles: Image credit lines on two items.                                                                                                                                                                 |
| 82  | Open Culture             | **67**  | 15/15          | 1/3                   | =                                   | Articles: Author bio boilerplate at end of reposts.                                                                                                                                                        |
| 83  | The Points Guy           | **67**  | 20/20          | 1/3                   | =                                   | Articles: Disclaimers and related-reading lists.                                                                                                                                                           |
| 84  | Literary Hub             | **62**  | 9/10           | 1/3                   | ▲ 57 → 62 · 1 summary, 1 now good   | Summaries: Lit Hub Daily summary is a pipe-joined digest promo. Articles: Book Marks promo line in list pieces.                                                                                            |
| 85  | Nielsen Norman Group     | **57**  | 16/20          | 1/3                   | =                                   | Summaries: UX Conference items share the same promo tagline ('Take up to 5 in-depth training courses...'). Articles: Promo and cross-link lines. Labels: 1 whole article labelled a preview.               |
| 86  | UX Collective            | **57**  | 8/10           | 1/3 (2 empty)         | =                                   | Summaries: Item 7 runs a pull quote and its credit into the text ("❝ The only way... ❞ Lucia Caminos, Grand Theft Auto VI."); one summary is empty. Articles: Empty or mismatched deck text.               |
| 87  | Budget Bytes             | **50**  | 10/10          | 0/3                   | =                                   | Articles: Related-recipe lists at the end.                                                                                                                                                                 |
| 88  | Carbon Brief             | **50**  | 12/12          | 0/3                   | =                                   | Articles: Related article lists at the end.                                                                                                                                                                |
| 89  | CSS-Tricks               | **50**  | 15/15          | 0/3                   | =                                   | Articles: Newsletter footer appended to each deck.                                                                                                                                                         |
| 90  | Design Milk              | **50**  | 12/12          | 0/3                   | =                                   | Articles: Repeated photo credit lines.                                                                                                                                                                     |
| 91  | Dezeen                   | **50**  | 40/40          | 0/3                   | =                                   | Articles: Caption labels and Read: related links.                                                                                                                                                          |
| 92  | IGN                      | **50**  | 20/20          | 0/3                   | =                                   | Articles: Guide/deal promos and follow rows at the end.                                                                                                                                                    |
| 93  | MarkTechPost             | **50**  | 10/10          | 0/3                   | =                                   | Articles: Extension promo and related-coverage lines at end.                                                                                                                                               |
| 94  | Minimalist Baker         | **50**  | 4/4            | 0/3                   | =                                   | Articles: Source link footer on every preview.                                                                                                                                                             |
| 95  | Nomadic Matt             | **50**  | 10/10          | 0/3                   | ▲ 40 → 50 · 2 summaries, 2 now good | Articles: Affiliate disclaimers and booking promos.                                                                                                                                                        |
| 96  | NPR Health               | **50**  | 10/10          | 0/3                   | =                                   | Articles: Image credit line on every item. Labels: 2 previews labelled whole.                                                                                                                              |
| 97  | RecipeTin Eats           | **50**  | 4/4            | 0/3                   | =                                   | Articles: Related-recipe list and Jaffle mascot section on every recipe.                                                                                                                                   |
| 98  | The Pragmatic Engineer   | **50**  | 15/15          | 0/3                   | =                                   | Articles: Newsletter intro boilerplate on every item.                                                                                                                                                      |
| 99  | Nature                   | **49**  | 39/40          | 0/3                   | ▲ 48 → 49 · 2 summaries, 1 now good | Summaries: Author Correction summary is only a citation/date line. Articles: Published-online/doi dateline plus abstract only. Labels: 2 previews labelled whole.                                          |
| 100 | Mongabay                 | **48**  | 31/32          | 0/3                   | =                                   | Summaries: Series label run into the lede: 'Founder's Briefs: An occasional series...'. Articles: Truncated with "originally published" footer.                                                            |
| 101 | 9to5Mac                  | **46**  | 37/40          | 0/3                   | =                                   | Summaries: Podcast items repeat the same 'Listen to a recap...' blurb (9to5Mac Daily). Articles: Each preview ends with a "more…" interface label.                                                         |
| 102 | The Atlantic             | **46**  | 23/25          | 0/3                   | =                                   | Summaries: Space photo items carry only a series label, e.g. "Day 17 of the 2026 Space Telescope Advent Calendar". Articles: Newsletter, podcast and editor-note boilerplate.                              |
| 103 | Afford Anything          | **45**  | 9/10           | 0/3                   | =                                   | Summaries: One summary is a newsletter promo ('Free Download · The Takeaway'). Articles: Podcast posts carry sign-up boxes and sponsor reads.                                                              |
| 104 | The Guardian Economics   | **45**  | 18/20          | 0/3                   | = · 1 summary                       | Summaries: Summary about another story, e.g. editorial on Burnham plan shows an Isabella Weber blurb. Articles: Live-blog teasers and signup lines.                                                        |
| 105 | Inside Climate News      | **40**  | 8/10           | 0/3                   | =                                   | Summaries: Series blurbs lead the summary (e.g. The Dam Next Door: Third in a partnership...). Articles: Bylines in the preview text.                                                                      |
| 106 | Hacker News              | **38**  | 23/30          | 0/3 (3 empty)         | =                                   | Summaries: Four items have no summary, and others are site taglines or repeat the headline (e.g. 'The most powerful AI platform for enterprises'). Articles: Only a Comments link.                         |
| 107 | NASA                     | **35**  | 7/10           | 0/3                   | = · 3 summaries                     | Summaries: APOD summaries are site nav ('APOD Science APOD ... Archive Submissions Index Search'). Articles: Bylines, read-more and credit lines. Labels: 1 whole article labelled a preview.              |
| 108 | Hacker News Best         | **32**  | 19/30          | 0/3                   | =                                   | Summaries: Feed summaries are often site taglines or HN related-thread links (e.g. Mistral 5 Nano and Flash shows a generic enterprise-AI tagline) and several are empty. Articles: Link and points lines. |
| 109 | Investing.com            | **0**   | 0/10           | 0/3 (3 empty)         | =                                   | Summaries: Every summary is empty. Articles: No text.                                                                                                                                                      |
