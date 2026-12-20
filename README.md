# grubendol

A graph of what people know, believe and dispute, for any topic. It should stay readable for humans and, one day, hold all of human knowledge.

`npm install`, then `npm run dev` for the graph, `npm run check` for the records, and `npm run lint` and `npm test` for the code. Needs Node 23.6 or later.

The graph is at [grubendol.koljasam.com](https://grubendol.koljasam.com). `npm run build` writes the whole site to `dist/`, as files for any static host, see [Pages](#pages).

## Records

Every record is a JSON file of its own in `data/`, so it can be opened, edited, compared and linked to by itself.

| Record | Holds | File |
|---|---|---|
| `question` | Something people would want answered. Ends with a question mark | `questions/cd/ef/<id>.json` |
| `assertion` | Something somebody could say, not necessarily a fact. Starts with `~ ` and in lower case, except for names: "~ the Earth is getting warmer". | `assertions/…` |
| `link` | Leads `from` a question or assertion `to` another, with a `label` in any wording. Only for sorting and finding the way | `links/…` |
| `hyperedge` | Connects assertions with a meaning that code uses: one of five kinds, see below | `hyperedges/…` |
| `source` | The smallest possible reference to a paper, a book, a post or anything else, see below | `sources/gu/<key>.json` |
| rating | What one person gives a hyperedge or a link: a `value` from 0 to 1 for its `target` | `ratings/<GitHub login>/2026-12.jsonl`, one per line |
| phrase | A standard wording for labels, with the types of card it suits and a `color`, and `in` other languages if somebody translated it | `phrases.jsonl`, one per line |
| `translation` | The `text` of a question or assertion, whose `id` it has, in another language, see below | `translations/<lang>/cd/ef/<id>.json` |

An `id` is a UUIDv7, without meaning. The folders are its last four characters, because ids start with the time they were made and would otherwise all end up in the same few folders. A rating goes at the end of the file for the current month, which only that person adds to. The last one they gave a record counts.

`npm run check` says what is wrong with the files, the records and how they fit together.

### Kinds of hyperedges

The list is hardcoded in `src/model.ts`. It may grow slowly, but is never free text.

| Kind | Connects | Means |
|---|---|---|
| `answers` | one assertion to a question | This is a possible answer. Others may be true as well. Has no rating |
| `implies` | assertions to a conclusion | If all of them are true, so is the conclusion |
| `contradicts` | assertions to a conclusion | If all of them are true, the conclusion is not |
| `at-most-one` | two or more assertions | No two of them are true together |
| `at-least-one` | two or more assertions | One or more of them is true |

A conclusion is an assertion or another hyperedge, which then holds or not. The rating of a hyperedge is how likely it is to hold.

### Sources

```json
{
  "type": "source",
  "key": "gutenberg-bible-1455",
  "humanReadableRef": "Gutenberg Bible (1455)",
  "isPeerReviewed": false,
  "isCitable": true,
  "findMe": { "canonicalName": "Biblia latina", "freelink": "https://example.org/scan" },
  "rels": { "vulgate": "is a printed edition of" }
}
```

- **Any text names a source as `[[its-key]]`**, and shows its `humanReadableRef` there. That leads to the source's own page at `/source/<key>.html`, with everything that names it. No record has a field for sources.
- **A key never changes and is never used again**, because texts contain it. Author, year and a word or two of the title usually make a good one: `lee-2023-levitation`.
- **`humanReadableRef`** is as short as it can be without being mistaken for another source.
- **`isPeerReviewed` and `isCitable`** are for using the graph in academic work, and show on the source's page. The first is about the version that `findMe` leads to, so a preprint is not. The second is looser: Newton or Plato can be cited in a paper without any peer review, and a short video probably can't. Leave out what isn't known. Neither changes how likely anything is.
- **`findMe`** only takes `canonicalName`, `bestlink`, `freelink`, `originallink`, `archivelink`, `isbn10`, `isbn13` and `doi`. The list is in `src/model.ts`, and only grows if something can't be found with these.
- **`rels`** connects it to other sources by their key: "is a chapter in", "is a newer edition of". Nothing that anyone could dispute belongs here. The narrower or newer source names the other one, and the page of each shows both directions.
- **One source, many addresses.** `src/source.ts` brings the different ways to write a DOI, an ISBN or an arXiv, PubMed or PMC address into one form, and the check rejects two sources that share one. It can't know that a DOI and a PubMed address belong to the same paper, unless a source has both.

### Languages

```json
{
  "type": "translation",
  "id": "01a27f57-cb41-7779-8efa-ef4fdc0c063c",
  "lang": "de",
  "text": "Sollten Krankenhäuser Patienten mit MRT-Magneten untersuchen, die stärker als 3 Tesla sind?"
}
```

- **One language is enough.** Write a record in whichever you like, with `"lang": "de"` if it isn't English. Translations are optional, and a missing one is never a mistake. For a record in another language, one into English is welcome, because it makes duplicates easier to notice.
- **Translate what somebody wants to read**, such as a question with the claims around it. Add a translation only if somebody has read it and it says exactly the same, no more and no less certain. A wrong one is corrected or deleted.
- **It names the same sources** as the original, in any order. Links, hyperedges, ratings and sources have no language, so they are the same for everybody.
- **Labels stay in English in the records**, as that is what phrases are found by. The view shows a phrase in the reader's language if its `in` has it. The words for the kinds of hyperedges are the site's own, see [Words of the site](#words-of-the-site).
- **If a duplicate turns up in another language**, forward it with `sameAs` and keep its text as a translation of the one that stays.

### Rules

- **The graph is about the world, never about whoever works on it.** An assertion stays true or false no matter who reads, adds or rates it. What someone has read, searched, checked or not yet done is no assertion. If it matters, it goes in the commit message.
- **Evidence is a role, not a type.** An assertion is drawn as evidence if it names a source, and it neither answers a question nor follows from anything.
- **Every question and assertion stands on its own.** There are no topics or folders, so nothing else gives it context. Write "cows fed Bovaer", not "the cows in this trial", and name a source instead of writing "this study".
- **A useful assertion is neither too high-level nor too myopic.** "~ small studies can mislead" is true of almost everything and settles nothing. "~ cow 14 gave less milk on Tuesday" matters to nobody beyond one case. Don't add either kind, and never add one just to connect two topics.
- **Labels are for people, kinds are for code.** From, label and to of a link should read as a sentence. Any wording is allowed, and no code may depend on it. If it should count for or against something, it's a hyperedge.
- **Nothing hides without saying so.** Everything is a card, a link or a plate, or a source named in a text. What isn't shown yet is counted by a small `+3`.
- **Evidence goes to the nearest claim.** A study that followed teenagers for a year implies "*~ teenagers who use social media more feel worse a year later*", and that claim speaks to the answers. Don't link the study to the answers as well: it would be the same reason, told and counted twice. Only link it straight to an answer if no claim lies between them, or if it says something about that answer that the claim doesn't.
- **Steps on one scale are a ladder, not rivals.** "*A major cause*" implies "*makes it worse on average*". So only the weakest step answers the question, and each stronger one implies the next weaker one. What speaks for a step goes to the strongest one it reaches, and what speaks against goes to the weakest one it rules out. The rest follows.
- **Say a doubt once.** If it weakens several steps, look for the claim or step that they share and doubt that.
- **Put reasons that only work together into one hyperedge.** "*Pure copper sulfide drops at 385 K*" and "*LK-99 with copper sulfide shows the drop*" together imply that copper sulfide causes it. Reasons that work alone each get their own.
- **If a step can be disputed, write it as an assertion.** "*Reads as zero*" implies "*~ LK-99 has zero resistance*", which "*~ LK-99 is a superconductor*" implies as well. Other evidence can then speak to the step.
- **A doubt about a step goes to the hyperedge.** "*~ if only a small part superconducts, the whole can still show resistance*" contradicts that a superconducting LK-99 implies zero resistance. It says nothing against either assertion.
- **A doubt about a source goes to what rests on it.** "*~ [[ghods-2006-iranian-model]] is a study that has a stake in the result it reports*" contradicts the finding it may have bent, usually with a low rating.
- **What makes a source stronger goes to the step that uses it.** "*~ [[yip-2024-virtual-nose]] planned and registered their test before the data came in*" implies the hyperedge that leads on from the finding. If it implied the finding, that would no longer be drawn as evidence.
- **Say something about a source only if it changes how much it counts.** That it is an experiment or a survey doesn't. That it is the largest and most independent study of its question does.
- **Rivals exclude each other only if somebody says so**, with `at-most-one`.
- **Evidence that can't tell the answers apart gets a link to the question**, such as "doesn't settle", and no hyperedge.
- **A rating is an opinion, not a measurement.** For a hyperedge, ask how often the conclusion would turn out wrong although all it starts from is true. Whoever adds one rates it as well. Others can give their own, and people who disagree make the range wider.
- **Use a phrase if one fits.** Only the same wording can be counted and compared across topics. Any other wording is allowed, and is drawn in grey. `npm run check` lists those, because one that comes up often should become a phrase.
- **Colours say what phrases mean.** Phrases that mean nearly the same have nearly the same `hue`, and weaker ones have less `strength`. Teal is for, red is against, yellow is for limits, and blue is for how things are connected. Place a new phrase next to its closest relatives. The view picks the lightness.
- **An edit never changes the meaning.** It only words the same thing better. Whatever is linked to a record and how people rated it stays with it, so a new meaning needs a new record.
- **A false assertion stays**, and evidence speaks against it. A weak source stays too, and an assertion says what is wrong with it. Someone else's link or hyperedge that you disagree with gets a rating from you.
- **Only what no edit could fix is deleted**, such as something that is no question or assertion at all, together with what rests on it.
- **A duplicate becomes a forward.** Its file then only holds `type`, `id` or `key`, and `"sameAs"` with the id or key of the one that stays. Whatever pointed at it now means that one.
- **Git says who did what, when and why.** The message of a commit that adds records is a sentence or two in the author's own words: what they were after, how they went about it, and which model helped, if any. "Branching search from my thesis question, with Opus 5.5" or "Robustness probe on a topic with much math". It shows on every card that the commit changed. It's neither a topic, as records still stand on their own, nor a search log. Don't mix records and code in one commit.

### Why files

One file for all records would make any two contributions conflict. A database would give up forks, diffs and working offline. With one file for each, only two edits of the same record conflict, and that is when someone should look.

A full checkout should do for a few hundred thousand records. Beyond that, people and agents would ask a server that keeps a database of what is in git, and only fetch the files they edit. A server would also check a contribution only against what it touches. Neither is built.

### Left out on purpose

- **More about sources.** Authors, venues, citations and quotes aren't recorded. Anything worth saying about a source is an assertion that names it, so this doesn't turn into another reference manager.
- **Verdicts.** The graph works out a range for each assertion, but never calls one true or false.
- **Search logs.** Queries, hit counts and what was screened out belong to whatever tool someone uses to extend the graph, in its own cache. Only a search that surprisingly finds nothing may be worth a piece of evidence.

## The view

Without a question chosen, the page shows the broad questions: those other questions lead into, and that lead into nothing broader. Only the direction of links between questions counts, and links that people rate below 0.5 on average don't. `docs/roadmap/entry-points.md` says how robust that is and what else could make a good start. So link a narrower question to the broader one it helps answer, or it can only be found by search.

Once a question is chosen, it is in the middle. Its answers are on a ring around it, and what is connected to those on a ring around that, and so on through other assertions. The way ends at evidence, at another question and at an assertion that answers another question: what leads to that one is shown with its own question. A small `+3` beside a card says that it is linked to three more cards, so nothing is left out silently.

A question with more than 40 cards starts with its claims only. Its evidence is folded into the `+3` of the claims it speaks to, together with doubts about only that evidence. `MOST` in `src/store.ts` is that limit.

What a card is shows in its shape, not only its colour:

- The question in the middle is large and solid. Other questions are small outlined pills with dashed links.
- Assertions are filled, rounded and bold. The bar in them says how likely they are, see below.
- Links and answers lie flat between the cards. All other hyperedges float above them: a plate with legs to each member, thicker the higher its rating. One that leads to another floats a layer higher. They cast a shadow, and move a little faster than the cards as the view moves, like something closer to you, except for people who asked for less motion.
- Evidence is a plain slip with square corners and a bar on its left.
- A source named in a text is underlined, and opens its page in a new tab.

The list in the corner chooses the language of the texts and of the site's own words, and is only there if there is more than one. The language is part of the address, so a shared link opens in it. A text that isn't there in that language shows in the next one that the browser asks for, or else in its original one, with a small tag such as `en`.

To look around:

- Click `+3` to unfold those cards, about eight at a time and doubts about them last, and the minus to fold them again with everything unfolded from them. They have dashed outlines, because they aren't part of what the question is about. No other card moves.
- Click the arrow in a card's corner, or a label or plate, to open it in place, and again to close it. Open ones add only what the graph doesn't show: how people rated it, and its history in git. Several can be open at once. If the text is too small to read, the view zooms in, and back out once all are closed.
- Escape, or a click on the background, closes all that are open.
- Click a connected question to move it to the middle.

### Pages

| Address | Shows |
|---|---|
| `/` | Leads on to the language that the reader chose before, or else the first that their browser asks for |
| `/de/` | The broad questions, in German |
| `/de/question/<id>.html` | One question, in German |
| `/source/<key>.html` | One source, in English |
| `/de/source/<key>.html` | One source, in German |

- **Each page says what it is about**, for search engines and for shared links: a title, a description and its other languages. The description of a question lists its possible answers, the likeliest first. Without scripts, a page lists the answers and the connected questions.
- **A question that isn't translated** has a page in every language, but names the one in its original language as the real one.
- **Each question has a picture**, which shows in shared links, and on the start page for the broad ones. `tools/previews.ts` takes them of the finished site as the last step of the build, with Google Chrome or whatever Chromium the variable `CHROME` leads to. Of a large graph, it shows the middle. They aren't kept in git. `npm run dev` shows those of the last build.
- **A site at another address** has to be built with it, as in `SITE_URL=https://example.org/graph npm run build`. Pictures in shared links, the addresses of other languages and `sitemap.xml` only work with the real one.

### Words of the site

Buttons, hints and everything else that isn't a record are in `src/locales/<lang>.json`, and the code gets them with `t()` from [i18next](https://www.i18next.com). Numbers and plurals follow the language as well.

- **No words in the code.** `npm run lint` rejects them, and so do `npm run check` and `npm run build`. Inside JSX, `eslint-plugin-i18next` finds them, and everywhere else the rule in `tools/lint.ts`. What only shows in a terminal is exempt, see `.oxlintrc.json`.
- **As few as possible.** Don't explain what the page shows by itself.
- **Another language** needs a file with the same keys, and a line in `src/i18n.ts`. Until then, its pages have the English words around the translated texts.

### How likely

The bar in an assertion goes from 0 on the left to 1 on the right. It is wide if little is known, if few people rated the hyperedges, or if they disagree. `src/weigh.ts` works it out from all records at once, so an assertion has the same range under every question.

- Every assertion is true or false, and so is every hyperedge that another one leads to. The hyperedges say which combinations are likely, and the result is worked out exactly.
- This is repeated 200 times with somewhat different ratings and starting odds, and the bar shows the middle 80% of the results.
- An assertion that names a source starts out as likely, and any other as anything from unlikely to likely. The code can't tell whether the source agrees, so write what the source found and not what it got wrong.
- An assertion that nothing backs moves nothing else.

**Don't take the numbers at face value.** Most ratings were set by rule when the records were converted. Many weak remarks can still lift a false assertion, and the numbers mean little for questions of values or amounts. `docs/roadmap/sources-assertions-and-hyperedges.md` says what was tried.

## Code

| File | Does |
|---|---|
| `src/model.ts` | The record types, the sources named in a text, and where forwards lead |
| `src/language.ts` | Which language each text is shown in |
| `src/i18n.ts`, `src/locales/` | The site's own words in each language |
| `src/source.ts` | Recognises a source under different addresses |
| `src/rated.ts` | What several people's ratings amount to |
| `src/validate.ts` | What makes records invalid |
| `src/weigh.ts` | Works out how likely each assertion is |
| `src/store.ts` | What the app may ask for, answered from memory for now |
| `src/entry.ts` | Finds the broad questions to start from |
| `src/layout.ts` | Places the cards on rings, in the order that tangles the links least |
| `src/route.ts` | Bends the links around cards and finds room for their labels |
| `src/hub.ts` | Finds places for the plates of hyperedges with more than two members |
| `src/unfold.ts` | Finds room for unfolded cards without moving the others |
| `src/stub.ts` | Where the small `+3` beside a card goes |
| `src/geometry.ts`, `src/collect.ts` | What the files above share |
| `src/view.ts` | What is loaded, unfolded, placed and open, and how that changes |
| `src/GraphView.tsx` | Draws that with React Flow, and measures the cards |
| `src/Card.tsx` | What cards and links look like, closed and open |
| `src/Hyperedges.tsx` | The plates, legs and shadows above the cards |
| `src/Text.tsx` | A text with the sources it names |
| `src/tint.ts` | Turns the phrases' colours into CSS |
| `tools/data.ts` | Reads `data/`, and the history of each record from git |
| `tools/plugin.ts` | Puts both into the page, and makes the sources' pages |
| `tools/pages.ts` | What a source's page looks like |
| `tools/check.ts` | `npm run check` |
| `tools/youtube.ts` | Finds YouTube videos by what is said in them, and gets their subtitles, see below |
| `tools/lint.ts` | Finds words that aren't in `src/locales/` |
| `data/` | Example records on several topics |

`tools/youtube.ts` asks the [Filmot API](https://filmot.com/api-documentation), with the key in `FILMOT_API_KEY` or `.env`. `search` finds videos by their subtitles, for 5 credits, and `get` writes the subtitles of given videos with their times, for 2 credits per ten. It never asks for the same thing twice, and stops at 100 credits over all runs unless `FILMOT_BUDGET` says otherwise. Everything ends up in `texts/youtube/`, which git ignores, because most subtitles must not be published. Searching on YouTube itself finds other videos, and "Show transcript" there has the subtitles of many that Filmot lacks. Many videos about making money are invented stories read out by a machine, so look at who is speaking before using one.

The app only talks to the `Store` interface, and only ever asks about one record's surroundings. A server with a database can replace `MemoryStore` without changes to the view.

Rings are placed as a tree, but evidence often speaks to several assertions. Each card therefore gets one parent that decides its place, while all of its links are drawn. To keep the links outside that tree from getting tangled, `src/layout.ts` tries many orders and parents, places the best few, and keeps the one that is easiest to read. Then `src/route.ts` gives each link a curve that avoids cards first and other links second. Some crossings can't be avoided. The same records always give the same picture.
