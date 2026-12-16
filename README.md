# Belief graph

A prototype: can questions, beliefs, evidence and assertions alone hold three very different cases?

- [LK-99](data/lk-99.yaml): why its resistance drops and why it half levitates
- [Methane-reducing feed](data/methane-feed.yaml): what a dairy farmer in Denmark should do
- [Virtual nose](data/virtual-nose.yaml): whether it reduces cybersickness in VR

`npm install`, then `npm run dev` for the graph and `npm run check` for the records. Needs Node 23.6 or later.

## Records

| Record | Holds |
|---|---|
| `question` | Groups the beliefs that compete to answer it. `judged by` says what "best" means |
| `belief` | A statement about the world |
| `evidence` | What a source says or shows, with a link. You can dispute whether it says so; whether it's true is a belief |
| `thing` | A lab, company, place or product. Only add one if several records need it |
| `assertion` | A statement about other records: `from`, `verb`, `to`, `why`. Without `from` it's a comment (`says`) or a doubt (`doubts`). It can be about another assertion |
| `rating` | Who finds what how likely (`probability`, beliefs only) or agrees how much (`agree`, 1 to 5, assertions only) |

- Files are logs. Add a batch with `by` and `at` at the end, and don't change earlier ones. To correct a record, add a new one and an assertion with the verb `replaces`.
- `src/model.ts` lists the verbs the app understands. Any other wording is allowed and shown, but nothing is worked out from it.
- `answers`, `part of`, `about` and `origin` can be fields on a record. They become ordinary assertions.
- Give an assertion a name only if another record refers to it.

## How a belief stands

Evidence is linked to beliefs with `expected if` or `surprising if`, not "supports". It counts only if

- it's surprising under at least one rival belief and not under all of them,
- nobody has recorded a doubt about it, and
- it comes from another `origin` than what was already counted.

Nothing is multiplied into a probability.

## What the test showed

**Held up**

- LK-99 gets the same verdicts as the calculated matrix in `room-temperature-superconductor`, from plain-text judgments. This wasn't a blind test: the agent had seen the old judgments.
- "LK-99 is a superconductor" answers both LK-99 questions, so evidence against it adds up across them. The old project had to enter it twice, unlinked.
- "Fits every answer, so it can't help to choose" falls out by itself. It covers the levitation videos, and two of the five pieces of evidence on whether Bovaer makes cows ill.
- A talk on YouTube, a press release, a farm survey and a meta-analysis all fit `evidence`.

**Had to be added**

- `argues for` and `argues against`. "Expected if" makes no sense for "X is the best thing to do": a price is a reason, not a prediction.
- `thing`, to count labs once and to show that the maker of Bovaer co-authored three of the papers.

**Still weak**

- A belief made up to fit the evidence looks best. "A virtual nose only helps when people are moved passively" has nothing undoubted against it, and only a comment says why that means little.
- One doubt removes evidence completely, however small the doubt is.
- `requires` can't say "at least one of these", and nothing is worked out from it. If a required belief falls, the belief that needs it doesn't change.
- Every pair of evidence and belief needs its own judgment, where the old project could derive some from numbers.
- Ratings from people are untested. All records and the five probabilities come from one agent.

## Quotes

`npm run check` compares each quote with the source's text if it's in `texts/`, which git ignores. `texts/index.json` says which file belongs to which link. A match shows that the words are there, not that the evidence sums them up fairly.
