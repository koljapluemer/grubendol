# Sources, one kind of claim, and links with a fixed meaning

Status: built as a test on the branch `sources-and-hyperedges`, with all example records converted. Not decided. Written 2026-12-18.

The idea is to make the data model simpler and sturdier at once, so that it holds up against any topic and against many people's agents. It follows on from `weighing-evidence.md`, and would reverse two things the README leaves out on purpose: sources as records, and calculated ratings.

**Changed on 2026-12-19:** this is how the model was first built. Since then, sources are named in texts as `[[key]]` instead of through `states` hyperedges, quotes and visuals are gone, `evaluation` and the `weight` of a hyperedge became ratings, each answer has its own `answers`, contributions and versions were left to git, and every record is a file of its own. The README describes the current model. The calculation no longer has sources that are sound or not: an assertion that names one starts out as likely instead. On the example records, this moved the middle of a range by 0.02 on average and by 0.10 at most, and the top answer changed for 1 of 27 questions, where two answers were nearly even.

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

## What the test showed

The README on the branch describes the model as built. The open parts were settled like this:

| Open part | Choice |
|---|---|
| Who holds a weight | Each person. The author gives the first one, and others give theirs in an evaluation |
| What a weight measures | How likely the rule is to hold, from 0 to 1 |
| Soft links beside logical ones | No separate kinds. "Argues for" and "requires" are both `implies`, with different weights |
| How answers are marked | With a kind of their own, `answers`, which doesn't say that they exclude each other |

### What works

- **Everything fits.** 158 pieces of evidence, 114 beliefs, 421 links and 192 judgements became 103 sources, 468 assertions, 63 links and 477 hyperedges. Nothing had to be left out, and all quotes still match. 126 ways to name a source became 103 sources.
- **Doubts have a place.** "If only a small part superconducts, the whole can still show resistance" now speaks against the step from superconductor to zero resistance. Before, it could only be linked to one of the two claims.
- **The view stays readable** at the size of the example questions, up to 41 cards and 65 connections. Layout takes up to 0.6 s.
- **The ranges can be worked out exactly** for all records in about 0.2 s. At most 6 of the 381 unknowns have to be looked at together.
- **Repeating one remark does little**, as hoped: ten posts with the same remark for the superconductor move it from 0.00–0.42 to 0.00–0.47.

### What doesn't

| What was tried | Result |
|---|---|
| Weights off by up to 0.4 | The top answer changes in 15% of cases, and for LK-99 in 27% |
| 30% of the rules missing | 20%, and for LK-99 33% |
| Twenty different middling posts for the superconductor | 0.00–0.42 becomes 0.02–0.99 |
| The same twenty from a single source | 0.01–0.97, so hardly any better |

- **Many weak reasons still win.** A shared source only helps if it is unsound, and twenty claims that fit together make it look sound. `weighing-evidence.md` suggests letting each further weak reason count for less. That isn't built.
- **This is no better than the earlier prototype** at coping with wrong weights and missing links. The two weren't tested on the same questions, so this is only a rough comparison.
- **The result depends on how the rules are turned into numbers.** Three versions were tried. The first two let claims that nothing backs push their conclusions, and gave the superconductor 0.00–0.13 and similar, which looked better for the wrong reason.
- **Most weights are guesses by rule.** Only the LK-99 ones were looked at by hand.
- **Values and amounts get a range as well**, such as whether people may sell a kidney. It looks as meaningful as the others and isn't.
- **Two sources with the same data count as independent.** No kind says otherwise.

### Not tested

- The merged social-media set, with 64 cards and 219 links around one question. It is the real test for the view.
- More than one person. There are no evaluations yet, so nobody disagrees about any weight.
- Whether a reader understands the plates and bars.

### Before this goes to main

1. Try the view on the social-media set.
2. Decide whether ranges are shown at all. The records and the view work without them.
3. If they are, make further weak reasons count for less, and find a way to leave out questions of values and amounts.
