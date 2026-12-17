# Weighing evidence, and what happens when agents fill the graph

Status: explored with prototypes outside the app, nothing built. Written 2026-12-17.

Two questions led here. Could the graph work out how likely a belief is from the evidence linked to it? And would that survive its real use: many people running their own agents on web pages, papers and transcripts?

## In short

- **Don't show calculated ratings.** The README's rule stands. A calculation is possible, but copies of one source make it confidently wrong.
- **Give a few labels a meaning that code can use.** That allows useful checks without any rating. See "Meanings for links".
- **Agents can fill the graph well.** Five separate runs on one question agreed on the main answers, never read the same study in opposite ways, and quoted correctly.
- **The view is the first thing to fix.** Those five runs merged make 64 cards and 219 links around one question, which nobody can read.

## Calculating how likely a belief is

### What was tried

Each link from evidence to a belief got a weight, guessed from its label: 1 for "argues for" and "argues against", 0.45 for "is expected if" and "is surprising if". People could change the weights, and how far they trust a piece of evidence. Nothing calculated was stored, so a later change of mind reached every result.

| Way to calculate | What happened |
|---|---|
| Add up the links that lead straight to a belief | "LK-99 is a superconductor" came out as nearly certain. The evidence against it is linked to what it `requires`, one step away, and most of what speaks for it is just as expected under rival beliefs |
| Find the set of beliefs that goes against the least evidence, breaks no `requires` or `rules out`, and accepts at most one answer per question | LK-99 came out as it should. It also shows what someone would have to give up to believe something, which people can check without trusting a number |

The second way is close to Thagard's [coherence as constraint satisfaction](https://watarts.uwaterloo.ca/~pthagard/Articles/Pages/Cohere.Constrain.html) and to the belief graphs of [REFLEX](https://arxiv.org/pdf/2305.14250). Other options:

| Option | Good for | Weakness |
|---|---|---|
| Bayesian networks | Causes, diagnosis, reconstructing the past | Need starting odds and well-judged numbers |
| [Weighted argumentation](https://arxiv.org/abs/2603.06067) | Debates, also on ethics | The result is a strength without a fixed meaning |
| [Subjective logic](https://arxiv.org/pdf/cs/0606029) | Telling "no evidence" from "evenly split" | Says nothing about how claims connect |
| [Value-based argumentation](https://arxiv.org/pdf/cs/0207059) | Decisions, where people rank values differently | Says nothing about how strong evidence is |
| [A small probabilistic program per question](https://arxiv.org/html/2507.12547v2) | Quantities, mechanisms, forecasts | The model is code, not cards people can read |

### Where it fits and where it doesn't

It suits questions with one true answer among known rivals: what caused this, what is this, what happened. It misleads for:

- **How much?** The answer is an amount, not true or false.
- **What should we do?** It depends on goals, not only on facts.
- **What does this word mean?** The dispute isn't about the world.
- **Mathematics.** A million examples prove nothing, and one counterexample settles it.
- **Topics with planted or one-sided evidence.** A coherent set of false claims still looks coherent.

### How it breaks

Tested on a made-up example with 3 rival answers, and on the LK-99 records (21 pieces of evidence, 13 rules). Results are ranges from 0 to 1, narrower with more evidence.

| What goes wrong | Made-up example | LK-99 |
|---|---|---|
| Weights off by up to 0.4 | Top answer changes in 21% of runs | 7% |
| 30% of the links missing | 34% | 12% |
| Ten copies of one remark | 0.20–0.62 becomes 0.74–0.87 | |
| Twenty middling posts for the superconductor | | 0.14–0.22 becomes 0.50–0.55 |
| One person says A `requires` C, another that A `rules out` C | A drops to 0, whatever the evidence | A drops to 0, whatever the evidence |

Honest mistakes do little harm once a question has enough evidence. Copies do the most: the result gets wrong and more certain at once. Votes protect little while most links have one or none, and many people whose agents run the same model share its mistakes.

### If someone tries again

- Count where evidence comes from, not how many records there are, and let each further weak reason count for less.
- Settle facts before choices. If both are worked out together, disliking a consequence makes the fact behind it look less likely.
- Make `requires` strong but not absolute. The example records already hold an exception: a sample can superconduct in small, disconnected parts and still show resistance.
- Evidence that isn't linked to a rival answer reads as "says nothing about it". Often nobody has looked.
- Show a range, with its width for how little is known, and say that rival answers don't add up to 1. Never let red against green carry the meaning.
- A range should also get wider if few people judged the links, or if they disagree. The prototype's didn't.
- Show what the data says in the graph, and what was worked out from it elsewhere. Marking links as "set aside" by the calculation only confused.

## Meanings for links

Labels stay free text, and no code depends on their wording. But a phrase could carry a meaning next to its color, for example `"means": "requires"`. Existing links wouldn't change, and a label that is no phrase has no meaning for code.

| Meaning | Ask yourself | Phrases | Links now |
|---|---|---|---|
| answers | Could this be the answer? | answers | 76 |
| for, against | Would this surprise you less, or more, if the belief were true? | argues for, is expected if, argues against, is surprising if | 243 |
| requires | Can the first be true and the second false? If not, use it | requires | 22 |
| rules out | Can both be true? If not, use it | rules out | 6 |
| weakens | Is this a reason to trust that evidence less? | casts doubt on, may bias the sample behind, is a conflict of interest behind | 11 |
| repeats | Would this exist without the other one? If not, use it | none yet | 0 |
| shares data | Do both rest on the same people or data, without one repeating the other? | none yet | 0 |

Together they cover 358 of the 420 links. The others, such as "bears on" and "limits", are for people only.

**Only add a meaning if code does something different because of it.** Otherwise the list grows into an ontology that is hard to choose from and fits only the topics it started with. "Causes" fails that today, and a causal claim is better written as a belief, since people dispute it.

What the meanings allow without any rating:

- Fold repeats into their original: one card with "+9 repeats".
- Report contradictions, such as A requiring and ruling out the same thing.
- Report evidence that is linked to only some of the rival answers.

`repeats` has limits that came up in the test below. A source can change what it passes on, or repeat only one of its points, so folding must not hide the repeating card for good.

## Test: five agents, one question

Five agents got the same instructions and the question "Does social media use harm the mental health of teenagers?". They worked separately and wrote records in this format. A script made the ids and ran the check for them. What counts as good was written down before the results were in.

| | Result |
|---|---|
| Answers | The same four in all five runs: it harms them on average, the effect is too small to matter, it harms only some, those who feel bad use it more |
| Studies | 42 in total. 3 in all runs, 11 in at least three, 21 in only one |
| Judgements | 41 pairs of a study and a belief were judged by more than one run, never in opposite directions |
| Missing links | Each run left out about a third of the links that its own records allowed and another run had made |
| Quotes | All 89 match the saved texts. 51 were also confirmed with PubMed, the other 38 aren't there |
| Summaries | 20 were compared with their source, and none misstated it |
| Merged | 89 pieces of evidence became 46, and 51 beliefs became 25. `npm run check` passes |

### What it showed

1. **The view can't show it.** All 64 cards are placed in about a second, but the text is too small to read and the links can't be followed.
2. **Duplicates slip through.** Of 22 pieces of evidence that several runs had, 19 were cited under different addresses: PubMed, PMC, a DOI, a press release. The check compares addresses, so it only found those with the same quote. Beliefs in other words had to be matched by hand.
3. **Effect size has no place.** All five runs said so. "Slightly more depressed" and "at most a very small effect" became rival answers, though both can be true.
4. **Shared data isn't repetition.** Three runs missed a label for it, and one made up its own.
5. **Evidence about somebody else.** Many experiments tested young adults. Only general phrases fit, such as "Those who took part may not represent everyone", and none says that the step to teenagers is uncertain.
6. **Studies that contradict each other** only meet through a belief. Three runs wanted to link them directly.

### How far to trust it

- All five used the same model and instructions. Strangers with other tools will agree less.
- They read mostly abstracts and excerpts, and none used a video or podcast.
- What counts as "the same belief" in the merge was decided once, by the model that ran the test. Others may merge differently.
- A matching quote only proves as much as the text it is compared with. One agent typed in the words of a picture itself and said so. Another made a `repeats` link from memory.
- It doesn't show whether the graph helps a reader more than a one-page summary would. That is still the most important open question.

## Steps

1. **A view that copes with a popular question.** For example, show the rival answers first, each with its few strongest pieces of evidence for and against, and unfold the rest. "Strongest" must not become a hidden rating, so say what it is based on. The README promises that the graph shows everything, so this needs a decision.
2. **Recognise a study under different addresses,** for example by its DOI, and report it in `npm run check`.
3. **Ask for a size in beliefs about effects:** "by less than a tenth of a standard deviation", not "slightly".
4. **Add the meanings,** the phrases for repeats and shared data, and the checks for contradictions and gaps.
5. **Test it with a reader:** the graph against a one-page summary, on a question they don't know.

The records from the test aren't in the graph and shouldn't be added before the first two steps. They are kept outside the repo, and make a good test case for both.
