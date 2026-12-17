# Belief graph

[![Is climate change happening? A temperature spiral on an evidence card runs from blue to red, next to the belief it argues for](docs/media/climate-change.webp)](docs/media/climate-change.mp4)

[Watch the screencast](docs/media/climate-change.mp4) (26 seconds, no sound)

A graph of what people know, believe and dispute, for any topic. It should stay readable for humans and, one day, hold all of human knowledge.

`npm install`, then `npm run dev` for the graph, `npm run check` for the records and `npm test` for the code. Needs Node 23.6 or later.

## Records

| Record | Holds |
|---|---|
| `question` | Something people would want answered. Ends with a question mark |
| `belief` | A claim about the world: something somebody could say, not necessarily a fact. Starts with `~ ` and in lower case, except for names: "~ the Earth is getting warmer" |
| `evidence` | What a source says or shows, with the `source` and, if possible, a `quote` |
| `assertion` | A judgement of one `target`: a question, belief, piece of evidence or relationship, never another assertion. "I trust this evidence" |
| `relationship` | Leads `from` a question, belief or piece of evidence `to` another, with a `label`. Never to a relationship or assertion |
| `evaluation` | One person's verdict on somebody else's assertion or relationship: `agrees`, or not |
| `phrase` | A standard wording for assertions or labels, with the types of record it suits and a `color` |
| `contribution` | Records that were added together: the `author`'s GitHub login in lower case, and the `context` |

- **The graph is about the world, never about whoever works on it.** An assertion judges its target, and stays true or false no matter who reads, adds or evaluates it. What someone has read, searched, checked or not yet done is no assertion, belief or evidence. If it matters, it goes in the contribution's `context`.
- **Belief or assertion?** Questions, beliefs and evidence are about the world. Assertions are about the records. If you could say it about a record on a completely different topic, it's an assertion. If not, it's a belief or evidence, however much it sounds like a comment.
- **Every question, belief and piece of evidence stands on its own.** There are no topics or folders, so nothing else gives it context. Write "cows fed Bovaer", not "the cows in this trial".
- **A useful belief is neither too high-level nor too myopic.** "~ small studies can mislead" is true of almost everything and settles nothing. "~ cow 14 gave less milk on Tuesday" matters to nobody beyond one case. Don't add either kind, and never add a belief just to connect two topics. Two standard assertions mark beliefs that slipped through.
- **Labels are for people.** From, label and to should read as a sentence: "~ a faulty contact *answers* Why does the resistance drop?" Any wording is allowed, and no code may depend on it.
- **Nothing hides behind anything else.** Everything is a card, a link between cards or a dot on either, so the graph shows all of it. `npm run check` rejects a link that leads to a link or to an assertion, and an assertion about an assertion.
- **A link that needs a reason skips a step: write that step as a belief.** Don't write "*Reads as zero* is expected if *~ LK-99 is a superconductor*, because *~ a superconductor has zero resistance*". Write "*Reads as zero* argues for *~ LK-99 has zero resistance below 385 K*", which *~ LK-99 is a superconductor* requires. The step is a claim people can test and dispute, so other evidence can link to it, and rival beliefs can require or rule out the same step. If the step is obvious, the link needs no reason. A belief that only repeats the link it replaces isn't a step.
- **A judgement with a reason is a link from the reason.** "*~ farms with problems are more likely to answer a survey* may bias the sample behind *434 of 644 farms said their cows gave less milk*". If the reason is only about how the evidence came about, and could be said about evidence on any topic, it needs no card: make it the assertion. Say "Many dropped out, which may have changed the result", not "I don't trust this" because many dropped out. To disagree with an assertion or a link, evaluate it.
- **Evidence that can't tell the answers apart links to the question, once.** "*In 110 people, a virtual nose had no significant effect* doesn't settle *Does showing a virtual nose reduce cybersickness?*" Calling it expected under every answer would look like support for each of them. If it only fails to test one belief, link it to that belief with the same label. Why it settles nothing is a judgement of the evidence, or a belief that casts doubt on it.
- **Use a phrase if one fits.** Only the same wording can be counted and compared across topics. Any other wording is allowed, and is drawn in grey. `npm run check` lists those, because one that comes up often should become a phrase.
- **Colours say what phrases mean.** Phrases that mean nearly the same have nearly the same `hue`, and weaker ones have less `strength`. Teal is for, red is against, yellow is for limits, blue is for how things are connected, and pale purple is for what kind of evidence something is. Place a new phrase next to its closest relatives. The view picks the lightness.
- **What kind of evidence something is** is a judgement too: "This is a survey". So people can disagree, and evidence can be of two kinds.
- **Evidence can show itself.** Its `visual` names a file in `src/visuals/`, and that code draws a square inside the card. "Visuals" below says how to add one. The picture stands for itself, so the text is only its title: "Global average temperature, year by year". What to conclude from it belongs in its links, and a particular fact in it is a belief of its own, so that people can dispute either.
- **Records never change.** An edit adds the next `version` under the same `id`. Relationships and assertions follow the latest version, but an evaluation only counts for the `targetVersion` it judged.
- **Nothing is deleted, but what doesn't belong at all is withdrawn.** A false belief stays, and evidence speaks against it. Weak evidence stays, and is judged: "The source has been retracted". Bad wording gets a better version. Only a record that no version could fix is withdrawn: a duplicate, something that is no question or claim at all, or evidence from a source that doesn't exist. Its next version repeats it with `"withdrawn": true`, and `"sameAs"` names the record it duplicates. A version without `withdrawn` brings it back, and its contribution says who withdrew it. The view leaves out a withdrawn record with its links and the assertions about them. `npm run check` lists those, since they may be somebody else's work: point them at the record it is the same as, or withdraw them too. Someone else's link or assertion that you disagree with isn't withdrawn, but evaluated.
- **A contribution says who answers for records, and how they came about.** The `context` is a sentence or two in the author's own words: what they were after, how they went about it, and which model helped, if any. "Branching search from my thesis question, with Opus 5.5" or "Robustness probe on a topic with much math". No code may depend on its wording. It's neither a topic, as records still stand on their own, nor a search log.
- **The author is the person behind the account, not the model they used.** So two models run by one person are one voice. Who worked on a record isn't stored with it, but follows from the contributions its versions belong to.
- **Writing something already says that you agree with it**, so don't evaluate your own assertions and links, and agreeing with them isn't counted. If you change your mind, evaluate them with `agrees: false`.
- Every record also has an `id` (a UUIDv7, without meaning), a `created` date and, unless it is one, the id of the `contribution` it came with.

### Left out on purpose

- **Sources as records.** A source is a title and a link inside the evidence, and that's all. Records for papers, authors, venues or citations would turn this into another reference manager, and those exist. The price is accepted: a judgement of a whole source is repeated on each piece of evidence from it, and a source without evidence here can't be recorded. If two pieces of evidence may rest on the same people or data, ask that as a question that bears on both.
- **Calculated ratings.** No scores or verdicts are worked out from the records. People see the evidence and judge for themselves.
- **Search logs.** Queries, hit counts and what was screened out belong to whatever tool someone uses to extend the graph, in its own cache. Only a search that surprisingly finds nothing may be worth a piece of evidence.

## The view

Without a question chosen, the page shows the broad questions: those other questions lead into, and that lead into nothing broader. Only the direction of links between questions counts, and links most people reject don't. `docs/roadmap/entry-points.md` says how robust that is and what else could make a good start. So link a narrower question to the broader one it helps answer, or it can only be found by search.

Once a question is chosen, it is in the middle. Its beliefs are on a ring around it, and what is linked to those on a ring around that, and so on through beliefs. The way ends at evidence, at another question and at a belief that answers another question: what leads to that belief is shown with its own question. A small `+3` beside a card says that it is linked to three more cards, so nothing is left out silently.

What a card is shows in its shape, not only its colour:

- The question in the middle is large and solid. Other questions are small outlined pills with dashed links.
- Beliefs are filled, rounded and bold. Those linked to the question in the middle have a heavier link to it.
- Evidence is a plain slip with square corners, a bar on its left and its source underneath. If it has a visual, that runs in a square on top, and nobody has to open or start anything.

To look around:

- Each dot on a card or on a link's label is an assertion about it, in that assertion's colour. Hover over the dots to read them.
- Click `+3` to unfold those cards, eight at a time, and the minus to fold them again with everything unfolded from them. They have dashed outlines, because they aren't part of what the question is about. No other card moves.
- Click the arrow in a card's corner, or a link's label, to open it in place, and again to close it. Open ones add only what the graph doesn't show: the quote, a link to the source, the assertions in words, how many people agree, and who added it in what context. Several can be open at once. If the text is too small to read, the view zooms in, and back out once all are closed.
- Escape, or a click on the background, closes all that are open.
- Click a connected question to move it to the middle.

## Code

| File | Does |
|---|---|
| `src/model.ts` | The record types, and which records are withdrawn or hidden |
| `src/validate.ts` | What makes records invalid |
| `src/store.ts` | What the app may ask for, answered from memory for now |
| `src/entry.ts` | Finds the broad questions to start from |
| `src/layout.ts` | Places the cards on rings, in the order that tangles the links least |
| `src/elk.ts` | Places them with ELK instead, if asked to |
| `src/route.ts` | Bends the links around cards and finds room for their labels |
| `src/unfold.ts` | Finds room for unfolded cards without moving the others |
| `src/stub.ts` | Where the small `+3` beside a card goes |
| `src/geometry.ts`, `src/collect.ts` | What the files above share |
| `src/view.ts` | What is loaded, unfolded, placed and open, and how that changes |
| `src/GraphView.tsx` | Draws that with React Flow, and measures the cards |
| `src/Card.tsx` | What cards and links look like, closed and open |
| `src/Visual.tsx` | The square in a card that a visual runs in |
| `src/visuals/` | The visuals, one `.tsx` file each, and what they share |
| `src/tint.ts` | Turns the phrases' colours into CSS |
| `data/contributions.jsonl` | Who added the records below, and in what context |
| `data/phrases.jsonl` | The phrases, one per line |
| `data/seed.jsonl` | Example records on several topics, one per line |
| `data/temperature.json` | The temperature record that two visuals draw |

The app only talks to the `Store` interface, and only ever asks about one record's surroundings. A server with a database can replace `MemoryStore` without changes to the view.

Rings are placed as a tree, but evidence often speaks to several beliefs. Each card therefore gets one parent that decides its place, while all of its links are drawn. To keep the links outside that tree from getting tangled, `src/layout.ts` tries many orders and parents, places the best few, and keeps the one that is easiest to read. Then `src/route.ts` gives each link a curve that avoids cards first and other links second. Some crossings can't be avoided. The same records always give the same picture.

`VITE_LAYOUT=elk npm run dev`, or `build`, places the cards with [ELK](https://eclipse.dev/elk/)'s radial algorithm instead. It isn't needed for any graph so far, but is kept to compare with, should our own placement handle a new shape of graph badly. Its 1.5 MB are only loaded if it is used.

## Visuals

A visual is a React component that fills a square. To add one, put `src/visuals/my-visual.tsx` there with the component as its default export, and write `"visual": "my-visual"` in a piece of evidence. Nothing else needs to know about it.

- It makes its point without being touched. Pointing at it or clicking it may add something, but nothing may depend on that.
- If it's animated, it exports its `duration` in milliseconds and passes `animate` a function that draws how far it is, from 0 to 1. The square keeps the time and adds the buttons to pause, play and restart. It plays again and again, stops while out of view, and shows the finished picture to people who asked for less motion until they press play.
- It explains its own axes, units and colours, but not what to conclude.
- It draws real data from the evidence's source. If a belief states a fact that nobody but us read off that data, `tools/visuals.test.ts` tests it, so that newer data can't quietly make it wrong.
- The code is part of this site and reviewed like the rest of it. Records only hold its name.

The warming stripes and the climate spiral are Ed Hawkins' ideas. Both draw HadCRUT5, the temperature record of the Met Office (© British Crown Copyright, under the [Open Government Licence](http://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/)). `node tools/fetch-temperature.ts 5.2.0.0` fetches it again, or another version. The stripes leave out the current year until it is over, and the spiral goes up to the latest month.

## Quotes

`npm run check` compares each quote with the source's text if it's in `texts/`, which git ignores. `texts/index.json` says which file belongs to which link. A match shows that the words are there, not that the evidence sums them up fairly.
