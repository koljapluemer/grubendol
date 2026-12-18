# Sources, one kind of claim, and links with a fixed meaning

Status: an idea and a first evaluation of it, nothing built or decided. Written 2026-12-18.

The idea is to make the data model simpler and sturdier at once, so that it holds up against any topic and against many people's agents. It follows on from `weighing-evidence.md`, and would reverse two things the README leaves out on purpose: sources as records, and calculated ratings.

## In short

- **The core is right**, and the findings in `weighing-evidence.md` already argue for most of it.
- **Four parts need tightening** before it holds up: who holds a weight, what a weight measures, soft links beside logical ones, and how answers are marked.
- **Next: write the model out by hand** for the LK-99 records and the merged social-media set, before any code.

## The idea

| Part | What changes |
|---|---|
| Sources | `source` comes back as a record, as the smallest possible reference to a book, a paper, a tweet or anything else. The aim is not to replicate BibTeX |
| Questions | Stay as they are |
| Assertions | Everything else becomes an assertion. It can be about the world, about a source ("~ Snyder 2019 is using a very small sample size") or about another assertion ("~ criticizing Snyder 2019 is misunderstanding the paper") |
| Labelled links | Links with a free-text label connect questions and assertions, only for sorting and finding the way: "leads to", "is sub-question of" |
| Hyperedges | The graph becomes a hypergraph. A small, hardcoded list of hyperedge types connects the nodes, with meanings such as "if A is true, B can't be true" or "A or B or both must be true". The list may grow slowly, but is never free text |
| Weights | Hyperedges may carry a weight, for strength. |
| Levels | A hyperedge can itself be judged, so there may be several levels |
| The view | Nodes keep the ring layout, with one view per question. Hyperedges float above it, in multiple layers, in a fake 3D view, with slight parallax and shadows |
| Calculation | With all of this, a belief can get a numerical confidence range in a Bayesian style |

## What to keep

### Sources as minimal records

The test with five agents found 19 of 22 shared studies cited under different addresses. Copies of one source did the most harm to the calculation: the result got wrong and more certain at once. Both problems need a source to have an identity.

A source should hold a title and its identifiers, and nothing else. Whatever else there is to say about it is an assertion about it. That keeps it from growing into a reference manager.

### Belief and evidence as one kind of record

Evidence becomes a role instead of a type: an assertion is evidence where a source states it, and the quote belongs to that link. This has three benefits:

- Ten posts that repeat one remark become one assertion with ten "stated by" links, so repetition shows in the structure.
- The same claim can be evidence in one place and disputed in another, which is how it is in the world.
- The rule that tells a belief from an assertion goes away. It exists because the difference is hard to see.

The view can still draw evidence as a slip and a belief as a filled card, since it can tell the role from the links.

### Free text to find the way, fixed types for meaning

This is cleaner than letting a phrase carry a meaning next to its colour. A label is only for people, and a type is only what code uses. Nobody has to wonder which of the two a link is.

### Links with more than two members

They earn their place for premises that only work together: "E and W together support H". The README rule "a link that needs a reason skips a step" is a workaround for not having this.

They also save links. Three rival answers need three "rules out" links between them, and four need six. One link with all of them as members says the same.

A hypergraph with typed hyperedges is a factor graph, which is what Markov logic and probabilistic soft logic calculate on. So the calculation is well understood.

### Misc

- Recursive assertions does *not* mean to allow agents to slop irrelevant shit like whether they have read a paper into the graph