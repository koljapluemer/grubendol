# Filters, and layout that keeps up with them

Status: not started, not a priority. Written 2026-12-16, with the times from 2026-12-17.

People should be able to filter a graph, for example to "formal academic sources only" or "hide what only matters within the EU". The cards that are left then need a new layout. Some people will do this often, and many never will.

## Decision: lay out live, not at build time

Laying out every graph at build time and caching the result was considered. Filters combine into too many views to prepare them all, so live layout has to be good anyway. Once it is, a cache would only save the wait on the first, unfiltered view.

Build-time layout also has these drawbacks:

- Card heights depend on the font, and `system-ui` differs between computers. We would have to ship a font and measure cards in a headless browser during the build.
- One edit can affect the graphs of several questions.
- It stops working once records are edited on a server, unless layout also runs there.

## Where things stand

`src/layout.ts` searches for a card order that tangles the links little, then `src/route.ts` bends the links around cards. Measured in Node:

| Graph | Time |
|---|---|
| The example questions, 3 to 40 cards | up to about 0.3 s, mostly the search |
| Made up, 60 cards and 112 links | about 0.5 s |
| Made up, 300 cards and 562 links | about 1.3 s, with the search skipped |

All of it runs on the page's main thread.

## Steps

1. **Start a filtered layout from the current one.** Keep the remaining cards in their order and under their parents, close the gaps between them, and route the links again. Without the search this should take tens of milliseconds at today's sizes (an estimate, not measured). Cards also stay roughly where people remember them.
   - A card whose parent is hidden needs a new one.
   - If a filter hides most cards, the old order may no longer be good. Run the full search then, for example when more than half are gone.
2. **Animate the move**, so that people can follow where cards went.
3. **Remember layouts while the page is open**, by what is shown. Turning a filter off then brings back the same picture as before.
4. **Move layout to a web worker** once graphs are large enough to freeze the page. A quick layout could show first while the search goes on. Only swap in a better one if the user hasn't started to read or pan, or offer it as a "Tidy up" button.

## Filters in the data

What these filters need to know is a judgement about a record, so it fits assertions with standard phrases, such as "is a formal academic source" or "only matters within the EU". A judgement with a reason is a link with a standard label instead, such as "is a conflict of interest behind", so a filter has to look at both. People can then disagree with it, and a filter is a choice of phrases.

Open questions:

- What happens to cards that nobody has judged? Suggestion: keep them visible and say how many there are, so that missing judgements don't look like missing evidence.
- What if people disagree about a judgement?
- What happens to evidence when the belief it is linked to is hidden?

## When to think about build time again

If graphs regularly reach hundreds of cards, or the first view feels slow. Store only the order and parents of the cards then, not their positions. Those barely depend on the font, and each browser can do the fast last step with its own card sizes.
