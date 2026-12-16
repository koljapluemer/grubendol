# Belief graph

A graph of what people know, believe and dispute, for any topic. It should stay readable for humans and, one day, hold all of human knowledge.

`npm install`, then `npm run dev` for the graph, `npm run check` for the records and `npm test` for the code. Needs Node 23.6 or later.

## Records

| Record | Holds |
|---|---|
| `question` | Something people would want answered. Ends with a question mark |
| `belief` | A statement about the world, which may be true or not |
| `evidence` | What a source says or shows, with the `source` and, if possible, a `quote` |
| `assertion` | A judgement of one `target`: a question, belief, piece of evidence, relationship or another assertion. "I trust this evidence" |
| `relationship` | Leads `from` one of the above `to` another, or to a relationship, with a `label` |
| `evaluation` | One person's verdict on an assertion: `agrees`, or not |
| `phrase` | A standard wording for assertions or labels, with the types of record it suits and a `color` |

- **Belief or assertion?** Questions, beliefs and evidence are about the world. Assertions are about the records. If you could say it about a record on a completely different topic, it's an assertion. If not, it's a belief or evidence, however much it sounds like a comment.
- **Every question, belief and piece of evidence stands on its own.** There are no topics or folders, so nothing else gives it context. Write "cows fed Bovaer", not "the cows in this trial".
- **A useful belief is neither too high-level nor too myopic.** "Small studies can mislead" is true of almost everything and settles nothing. "Cow 14 gave less milk on Tuesday" matters to nobody beyond one case. Don't add either kind, and never add a belief just to connect two topics. Two standard assertions mark beliefs that slipped through.
- **Labels are for people.** From, label and to should read as a sentence: "A faulty contact *answers* Why does the resistance drop?" Any wording is allowed, and no code may depend on it.
- **Reasons are beliefs or evidence too.** They are linked to the relationship or assertion they are a reason for: "A superconductor has zero resistance" *explains why* another relationship holds. So each is written once, and can have evidence of its own.
- **Use a phrase if one fits.** Only the same wording can be counted and compared across topics. Any other wording is allowed, and is drawn in grey. `npm run check` lists those, because one that comes up often should become a phrase.
- **Colours say what phrases mean.** Phrases that mean nearly the same have nearly the same `hue`, and weaker ones have less `strength`. Teal is for, red is against, yellow is for limits, blue is for how things are connected, and pale purple is for what kind of evidence something is. Place a new phrase next to its closest relatives. The view picks the lightness.
- **What kind of evidence something is** is a judgement too: "This is a survey". So people can disagree, and evidence can be of two kinds.
- **Records never change.** An edit adds the next `version` under the same `id`. Relationships and assertions follow the latest version, but an evaluation only counts for the `assertionVersion` it judged.
- Every record also has an `id` (a UUIDv7, without meaning), an `author` and a `created` date.

## The view

One question is always in the middle. Its beliefs are on a ring around it, and what is linked to those on a ring around that. Nothing is left out: zoom and pan to read it all.

What a card is shows in its shape, not only its colour:

- The question in the middle is large and solid. Other questions are small outlined pills with dashed links.
- Beliefs are filled, rounded and bold. Those linked to the question in the middle have a heavier link to it.
- Evidence is a plain slip with square corners, a bar on its left and its source underneath.

To look around:

- Each dot on a card is an assertion about it, in that assertion's colour. Hover over the dots to read them.
- Click a connected question to move it to the middle.
- Click anything else, including a link's line or label, or the question in the middle, to see its source, relationships and assertions. A number in a link's label says how many reasons and assertions are attached to that link.

## Code

| File | Does |
|---|---|
| `src/model.ts` | The record types, and what makes records invalid |
| `src/store.ts` | What the app may ask for, answered from memory for now |
| `src/layout.ts` | Places the cards with ELK's radial algorithm, in the order that tangles the links least |
| `src/route.ts` | Bends the links around cards and finds room for their labels |
| `src/GraphView.tsx` | Draws the graph with React Flow |
| `src/Panel.tsx` | Shows one record in full |
| `src/tint.ts` | Turns the phrases' colours into CSS |
| `data/phrases.jsonl` | The phrases, one per line |
| `data/seed.jsonl` | Example records on three unrelated topics, one per line |

The app only talks to the `Store` interface, and only ever asks about one record's surroundings. A server with a database can replace `MemoryStore` without changes to the view.

ELK's radial algorithm needs a tree, but evidence often speaks to several beliefs. Each card therefore gets one parent that decides its place, while all of its links are drawn. ELK ignores the links outside that tree, so `src/layout.ts` tries many orders and parents, has ELK place the best few, and keeps the one that is easiest to read. ELK's radial algorithm doesn't route links either, so `src/route.ts` gives each a curve that avoids cards first and other links second. Some crossings can't be avoided. The same records always give the same picture.

## Quotes

`npm run check` compares each quote with the source's text if it's in `texts/`, which git ignores. `texts/index.json` says which file belongs to which link. A match shows that the words are there, not that the evidence sums them up fairly.
