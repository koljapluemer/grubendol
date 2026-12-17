# Where to start: entry points

Status: the first kind, broad questions, is built (`src/entry.ts`). The other kinds are ideas. Written 2026-12-16, with the numbers from 2026-12-17.

Someone who opens the graph without a question in mind needs a few doors into it. Hand-picking questions that seem interesting doesn't scale, and topics would bring back the folders the records do without. Luhmann's slip box had the same problem. Its index gave only a few entry points per keyword, and the links between slips did the rest. Here the entry points are worked out from the records, so that they work for any topic.

## Built: broad questions

A question is broad if other questions lead into it and it leads into no broader one. Questions that lead into each other in a circle are equally broad, and the oldest of them stands for the circle. The more questions lead into it, directly or through others, the higher it is listed. The start page shows each with the questions that lead into it directly.

Only the direction of links between two questions counts. Their wording doesn't, so "is part of", "bears on" or any other label work the same. Links that most of the people who evaluated them reject don't count.

`npm run check` says how many questions are under none of the broad ones. Those can only be found by search.

### How robust it is, on the example records

| Test | Result |
|---|---|
| Which questions are found | Reducing cybersickness (15 beneath), limiting climate change (6), whether climate change is real (2) and stronger MRI magnets (1) |
| Questions under one of them | 27 of 32 |
| Leave out any one link between questions | No broad question is lost except stronger MRI magnets, which rests on one link. For 5 of the 26 links, the question that was cut off becomes broad itself |
| Add the reverse of any one link | It makes a circle, and the oldest question in it stands for it. In 4 of 26 cases, that replaces a broad question with a narrower one or hides it behind another |
| Add one stray link from a broad question to an unrelated one | The unrelated one takes its place, with everything beneath. This is the weak spot, and why rejected links don't count |

What it depends on:

- **Links between questions.** Only 26 of 420 links in the example records connect two questions. The two LK-99 questions and "What would a superconductor that works at room temperature change?" are about the same thing, but they share a belief rather than a link, so none of them is broad. The kidney question stands alone, so it doesn't show at all. Whoever writes records should link a narrower question to the broader one it helps answer.
- **What authors bothered to write.** A broad question is one that someone broke into parts. That says how much work went into it, not how much it matters.
- **Evaluations.** Until people evaluate links, one stray link can move an entry point.

## Ideas for later

Each kind of entry point is a different reason to start somewhere, so the start page would give each one a place of its own and say which reason applies, instead of mixing them into one score.

- **Questions that stand alone.** Questions under no broad one, such as the kidney question, could be listed after the broad ones, those with the most answers and evidence first. This is the easiest step and closes the gap above.
- **Shared beliefs as links between questions.** A belief that answers one question and leads into another could count like a link between them. Check first whether that makes the LK-99 and superconductor questions come out right, and whether it creates circles everywhere.
- **Disputed questions.** Several rival answers, and evidence on both sides. Whether a link is for or against can be read from its phrase's colour (teal for, red against) without reading its wording. This depends on the colours keeping their meaning. On the examples, the kidney question and whether Bovaer cuts milk come out on top.
- **Settled questions.** A lot of evidence, almost all on one side, such as the LK-99 questions. A claim that was hyped and then disproved is one of the best ways in. How disputed a question is decides which of these two kinds it belongs to. It is not a score in either direction.
- **Questions that connect topics.** Without them, the map of questions would fall apart into separate groups.
- **Never an entry point.** A question that only feeds into other records and has no answers of its own, such as whether two papers tested the same people.
- **"A good place to start" as an assertion.** Once more than one person writes, anyone could mark a question with it, and others could evaluate that. It works like Luhmann choosing entry points by hand, but spread over many people.
- **Search over all cards**, where a belief or piece of evidence leads to its question. That is the door for people who know what they look for.
- **A map of the questions**, laid out like the graph one level up, with broad questions drawn larger. Beyond a few hundred questions it needs grouping by how they are linked, which has the same problem as filters in `filters-and-layout.md`.

Be careful with:

- **Ranking by how disputed a question is.** It would fill the start page with whatever people fight about most.
- **Activity and recency.** They say nothing until there are users, and then they reward noise.
- **Showing a belief on the start page.** It gives one side the front page. Entry points should be questions.
