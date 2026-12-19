# Belief graph

[![Is climate change happening? A temperature spiral on an evidence card runs from blue to red, next to the belief it argues for](docs/media/climate-change.webp)](docs/media/climate-change.mp4)

[Watch the screencast](docs/media/climate-change.mp4) (26 seconds, no sound)

A graph of what people know, believe and dispute, for any topic. It should stay readable for humans and, one day, hold all of human knowledge.

`npm install`, then `npm run dev` for the graph, `npm run check` for the records and `npm test` for the code. Needs Node 23.6 or later.

## Records

| Record | Holds |
|---|---|
| `source` | The smallest possible reference to a paper, a book, a post or anything else: a `title` and its `ids`, and nothing more |
| `question` | Something people would want answered. Ends with a question mark |
| `assertion` | Something somebody could say, not necessarily a fact. Starts with `~ ` and in lower case, except for names: "~ the Earth is getting warmer". With `about`, it judges one other record of any kind: "~ this is an experiment" |
| `link` | Leads `from` a question or assertion `to` another, with a `label` in any wording. Only for sorting and finding the way |
| `hyperedge` | Connects any number of records with a meaning that code uses: one of six kinds, see below. Its `weight`, from 0 to 1, is how likely the rule is to hold |
| `evaluation` | One person's verdict on a link or a judgement: `agrees`, or not. Or the `weight` they give a hyperedge |
| `phrase` | A standard wording for judgements or labels, with the types of record it suits and a `color` |
| `contribution` | Records that were added together: the `author`'s GitHub login in lower case, and the `context` |

### Kinds of hyperedges

The list is hardcoded in `src/model.ts`. It may grow slowly, but is never free text.

| Kind | Connects | Means |
|---|---|---|
| `states` | a source to an assertion, with the place (`where`), a `quote` or a `visual` | If the source is sound, this is true |
| `answers` | assertions to a question | These are possible answers. More than one may be true. Has no weight |
| `implies` | assertions to a conclusion | If all of them are true, so is the conclusion |
| `contradicts` | assertions to a conclusion | If all of them are true, the conclusion is not |
| `at-most-one` | two or more assertions | No two of them are true together |
| `at-least-one` | two or more assertions | One or more of them is true |

A conclusion can also be a source, which is then sound or not, or another hyperedge, which then holds or not. So a conflict of interest contradicts that a source can be taken at its word, and not the claim itself.

### Rules

- **The graph is about the world, never about whoever works on it.** An assertion stays true or false no matter who reads, adds or evaluates it. What someone has read, searched, checked or not yet done is no assertion. If it matters, it goes in the contribution's `context`.
- **Evidence is a role, not a type.** An assertion is drawn as evidence if a source states it, and it neither answers a question nor follows from anything. If ten posts repeat one remark, that is one assertion with ten `states`.
- **A judgement or a claim?** If you could say it about a record on a completely different topic, it's a judgement and needs `about`. If not, it's a claim of its own, and a hyperedge says what follows from it. A judgement has no effect on the ranges until a hyperedge uses it.
- **Every question and claim stands on its own.** There are no topics or folders, so nothing else gives it context. Write "cows fed Bovaer", not "the cows in this trial".
- **A useful claim is neither too high-level nor too myopic.** "~ small studies can mislead" is true of almost everything and settles nothing. "~ cow 14 gave less milk on Tuesday" matters to nobody beyond one case. Don't add either kind, and never add a claim just to connect two topics. Two standard judgements mark those that slipped through.
- **Labels are for people, kinds are for code.** From, label and to of a link should read as a sentence. Any wording is allowed, and no code may depend on it. If it should count for or against something, it's a hyperedge.
- **Nothing hides behind anything else.** Everything is a card, a link, a plate or a dot on one of those, or the source line on a card.
- **Put reasons that only work together into one hyperedge.** "*Pure copper sulfide drops at 385 K*" and "*LK-99 with copper sulfide shows the drop*" together imply that copper sulfide causes it. Reasons that work alone each get their own.
- **If a step can be disputed, write it as a claim.** "*Reads as zero*" implies "*~ LK-99 has zero resistance*", which "*~ LK-99 is a superconductor*" implies as well. Other evidence can then speak to the step.
- **A doubt about a step goes to the hyperedge.** "*~ if only a small part superconducts, the whole can still show resistance*" contradicts that a superconducting LK-99 implies zero resistance. It says nothing against either claim.
- **Rivals exclude each other only if somebody says so**, with `at-most-one`.
- **Evidence that can't tell the answers apart gets a link to the question**, such as "doesn't settle", and no hyperedge.
- **A weight is a judgement, not a measurement.** Ask how often the conclusion would turn out wrong although all it starts from is true. Anyone can give their own, and people who disagree make the range wider.
- **Use a phrase if one fits.** Only the same wording can be counted and compared across topics. Any other wording is allowed, and is drawn in grey. `npm run check` lists those, because one that comes up often should become a phrase.
- **Colours say what phrases mean.** Phrases that mean nearly the same have nearly the same `hue`, and weaker ones have less `strength`. Teal is for, red is against, yellow is for limits, blue is for how things are connected, and pale purple is for what kind of evidence something is. Place a new phrase next to its closest relatives. The view picks the lightness.
- **What kind of evidence something is** is a judgement too: "~ this is a survey". So people can disagree, and evidence can be of two kinds.
- **Evidence can show itself.** The `visual` of a `states` names a file in `src/visuals/`, and that code draws a square inside the card. "Visuals" below says how to add one. What to conclude from it belongs in its hyperedges, and a particular fact in it is a claim of its own, so that people can dispute either.
- **Records never change.** An edit adds the next `version` under the same `id`. Links, hyperedges and judgements follow the latest version, but an evaluation only counts for the `targetVersion` it judged.
- **Nothing is deleted, but what doesn't belong at all is withdrawn.** A false claim stays, and evidence speaks against it. A weak source stays, and is judged: "~ the source has been retracted". Bad wording gets a better version. Only a record that no version could fix is withdrawn: a duplicate, something that is no question or claim at all, or a source that doesn't exist. Its next version repeats it with `"withdrawn": true`, and `"sameAs"` names the record it duplicates. A version without `withdrawn` brings it back, and its contribution says who withdrew it. The view leaves out a withdrawn record with all that rests on it. `npm run check` lists those, since they may be somebody else's work: point them at the record it is the same as, or withdraw them too. Someone else's link, weight or judgement that you disagree with isn't withdrawn, but evaluated.
- **A contribution says who answers for records, and how they came about.** The `context` is a sentence or two in the author's own words: what they were after, how they went about it, and which model helped, if any. "Branching search from my thesis question, with Opus 5.5" or "Robustness probe on a topic with much math". No code may depend on its wording. It's neither a topic, as records still stand on their own, nor a search log.
- **The author is the person behind the account, not the model they used.** So two models run by one person are one voice. Who worked on a record isn't stored with it, but follows from the contributions its versions belong to.
- **Writing something already says that you agree with it**, so don't evaluate your own records, and agreeing with them isn't counted. If you change your mind, evaluate them after all.
- Every record also has an `id` (a UUIDv7, without meaning), a `created` date and, unless it is one, the id of the `contribution` it came with.

### One source, many addresses

A source lists its DOI, arXiv, PubMed or PMC number, or a web address. `src/source.ts` brings the different ways to write each into one form, and `npm run check` rejects two sources that share one. It can't know that a DOI and a PubMed number belong to the same paper, unless a source lists both.

### Left out on purpose

- **More about sources.** Authors, venues and citations aren't recorded. Anything worth saying about a source is an assertion about it, so this doesn't turn into another reference manager.
- **Verdicts.** The graph works out a range for each claim, but never calls one true or false.
- **Search logs.** Queries, hit counts and what was screened out belong to whatever tool someone uses to extend the graph, in its own cache. Only a search that surprisingly finds nothing may be worth a piece of evidence.

## The view

Without a question chosen, the page shows the broad questions: those other questions lead into, and that lead into nothing broader. Only the direction of links between questions counts, and links most people reject don't. `docs/roadmap/entry-points.md` says how robust that is and what else could make a good start. So link a narrower question to the broader one it helps answer, or it can only be found by search.

Once a question is chosen, it is in the middle. Its answers are on a ring around it, and what is connected to those on a ring around that, and so on through claims. The way ends at evidence, at another question and at a claim that answers another question: what leads to that claim is shown with its own question. A small `+3` beside a card says that it is linked to three more cards, so nothing is left out silently.

What a card is shows in its shape, not only its colour:

- The question in the middle is large and solid. Other questions are small outlined pills with dashed links.
- Claims are filled, rounded and bold. The bar in them says how likely they are, see below.
- Links and answers lie flat between the cards. All other hyperedges float above them: a plate with legs to each member, thicker the higher its weight. One that judges another floats a layer higher. They cast a shadow, and move a little faster than the cards as the view moves, like something closer to you, except for people who asked for less motion.
- Evidence is a plain slip with square corners, a bar on its left and its source underneath. If it has a visual, that runs in a square on top, and nobody has to open or start anything.

To look around:

- Each dot on a card, label or plate is a judgement of it, or of the source behind it, in that judgement's colour. Hover over the dots to read them.
- Click `+3` to unfold those cards, eight at a time, and the minus to fold them again with everything unfolded from them. They have dashed outlines, because they aren't part of what the question is about. No other card moves.
- Click the arrow in a card's corner, or a label or plate, to open it in place, and again to close it. Open ones add only what the graph doesn't show: the quote, a link to the source, the judgements in words, the weights, how many people agree, and who added it in what context. Several can be open at once. If the text is too small to read, the view zooms in, and back out once all are closed.
- Escape, or a click on the background, closes all that are open.
- Click a connected question to move it to the middle.

### How likely

The bar in a claim goes from 0 on the left to 1 on the right. It is wide if little is known, if few people have judged the weights, or if they disagree. `src/weigh.ts` works it out from all records at once, so a claim has the same range under every question.

- Every assertion and every source is true or false, and so is every hyperedge that another one judges. The hyperedges say which combinations are likely, and the result is worked out exactly.
- This is repeated 200 times with somewhat different weights and starting odds, and the bar shows the middle 80% of the results.
- A claim that nothing backs moves nothing else, and a source doesn't look worse for saying much.

**Don't take the numbers at face value.** Most weights were set by rule when the records were converted. Many weak remarks can still lift a false claim, and the numbers mean little for questions of values or amounts. `docs/roadmap/sources-assertions-and-hyperedges.md` says what was tried.

## Code

| File | Does |
|---|---|
| `src/model.ts` | The record types, and which records are withdrawn or hidden |
| `src/source.ts` | Recognises a source under different addresses |
| `src/validate.ts` | What makes records invalid |
| `src/weigh.ts` | Works out how likely each claim is |
| `src/store.ts` | What the app may ask for, answered from memory for now |
| `src/entry.ts` | Finds the broad questions to start from |
| `src/layout.ts` | Places the cards on rings, in the order that tangles the links least |
| `src/elk.ts` | Places them with ELK instead, if asked to |
| `src/route.ts` | Bends the links around cards and finds room for their labels |
| `src/hub.ts` | Finds places for the plates of hyperedges with more than two members |
| `src/unfold.ts` | Finds room for unfolded cards without moving the others |
| `src/stub.ts` | Where the small `+3` beside a card goes |
| `src/geometry.ts`, `src/collect.ts` | What the files above share |
| `src/view.ts` | What is loaded, unfolded, placed and open, and how that changes |
| `src/GraphView.tsx` | Draws that with React Flow, and measures the cards |
| `src/Card.tsx` | What cards and links look like, closed and open |
| `src/Hyperedges.tsx` | The plates, legs and shadows above the cards |
| `src/Visual.tsx` | The square in a card that a visual runs in |
| `src/visuals/` | The visuals, one `.tsx` file each, and what they share |
| `src/tint.ts` | Turns the phrases' colours into CSS |
| `data/contributions.jsonl` | Who added the records below, and in what context |
| `data/phrases.jsonl` | The phrases, one per line |
| `data/seed.jsonl` | Example records on several topics, one per line |
| `tools/convert.ts` | Made the records from the older format, once |
| `data/temperature.json` | The temperature record that two visuals draw |

The app only talks to the `Store` interface, and only ever asks about one record's surroundings. A server with a database can replace `MemoryStore` without changes to the view.

Rings are placed as a tree, but evidence often speaks to several claims. Each card therefore gets one parent that decides its place, while all of its links are drawn. To keep the links outside that tree from getting tangled, `src/layout.ts` tries many orders and parents, places the best few, and keeps the one that is easiest to read. Then `src/route.ts` gives each link a curve that avoids cards first and other links second. Some crossings can't be avoided. The same records always give the same picture.

`VITE_LAYOUT=elk npm run dev`, or `build`, places the cards with [ELK](https://eclipse.dev/elk/)'s radial algorithm instead. It isn't needed for any graph so far, but is kept to compare with, should our own placement handle a new shape of graph badly. Its 1.5 MB are only loaded if it is used.

## Visuals

A visual is a React component that fills a square. To add one, put `src/visuals/my-visual.tsx` there with the component as its default export, and write `"visual": "my-visual"` in a `states` hyperedge. Nothing else needs to know about it.

- It makes its point without being touched. Pointing at it or clicking it may add something, but nothing may depend on that.
- If it's animated, it exports its `duration` in milliseconds and passes `animate` a function that draws how far it is, from 0 to 1. The square keeps the time and adds the buttons to pause, play and restart. It plays again and again, stops while out of view, and shows the finished picture to people who asked for less motion until they press play.
- It explains its own axes, units and colours, but not what to conclude.
- It draws real data from the evidence's source. If a claim states a fact that nobody but us read off that data, `tools/visuals.test.ts` tests it, so that newer data can't quietly make it wrong.
- The code is part of this site and reviewed like the rest of it. Records only hold its name.

The warming stripes and the climate spiral are Ed Hawkins' ideas. Both draw HadCRUT5, the temperature record of the Met Office (© British Crown Copyright, under the [Open Government Licence](http://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/)). `node tools/fetch-temperature.ts 5.2.0.0` fetches it again, or another version. The stripes leave out the current year until it is over, and the spiral goes up to the latest month.

## Quotes

`npm run check` compares each quote with the source's text if it's in `texts/`, which git ignores. `texts/index.json` says which file belongs to which link. A match shows that the words are there, not that the evidence sums them up fairly.
