// What a graph shows at the moment: what is loaded, unfolded, placed and open. Every change gives a new view, and
// nothing here knows about React or the screen. GraphView.tsx draws it.
import type { Card, Relationship } from './model.ts'
import type { Size } from './geometry.ts'
import type { Layout } from './layout.ts'
import type { Neighbourhood, Surroundings } from './store.ts'
import { without } from './unfold.ts'

export type View = {
  hood: Neighbourhood
  /** Everything loaded so far. Its links also lead to cards that aren't shown. */
  known: Surroundings
  /** The cards that were unfolded, and which card each was unfolded from. Those unfolded first come first. */
  visitors: Map<string, string>
  /** How large the cards are drawn, for those that have been drawn. */
  sizes: Map<string, Size>
  /** Missing until the cards have been measured. Unfolded cards are added once they have been, too. */
  layout?: Layout
  /** The cards and links whose details are open. */
  open: Set<string>
}

export const viewOf = (hood: Neighbourhood): View => ({
  hood, known: { ...hood, relationships: [...hood.relationships, ...hood.beyond] }, visitors: new Map(), sizes: new Map(), open: new Set(),
})

export type Contents = {
  cards: Map<string, Card>
  links: Relationship[]
  /** The linked cards that aren't shown, for each card that has any. */
  beyond: Map<string, Set<string>>
}
/** Only depends on what is loaded and unfolded. */
export function contentsOf({ hood, known, visitors }: Pick<View, 'hood' | 'known' | 'visitors'>): Contents {
  const cards = new Map([...hood.nodes, ...known.nodes.filter((n) => visitors.has(n.id))].map((n) => [n.id, n]))
  const beyond = new Map<string, Set<string>>()
  for (const { from, to } of known.relationships) for (const [here, there] of [[from, to], [to, from]]) {
    if (cards.has(here) && !cards.has(there)) beyond.set(here, (beyond.get(here) ?? new Set()).add(there))
  }
  return { cards, links: known.relationships.filter((r) => cards.has(r.from) && cards.has(r.to)), beyond }
}

const merged = <T>(a: Map<string, T>, b: Map<string, T>) => new Map([...a, ...b])
const joined = <T extends { id: string }>(a: T[], b: T[]) => [...new Map([...a, ...b].map((x) => [x.id, x])).values()]

/** Shows the cards that were found around one. */
export function unfold(view: View, from: string, found: Surroundings): View {
  const { cards } = contentsOf(view)
  // It may have been folded away itself while they were loading.
  if (!cards.has(from)) return view
  const { known, visitors } = view
  return {
    ...view,
    known: {
      nodes: joined(known.nodes, found.nodes), relationships: joined(known.relationships, found.relationships),
      assertions: merged(known.assertions, found.assertions), verdicts: merged(known.verdicts, found.verdicts),
      contributions: merged(known.contributions, found.contributions),
    },
    // Whichever card showed another first keeps it, should two be unfolded at once.
    visitors: new Map([...visitors, ...found.nodes.filter((n) => !cards.has(n.id)).map((n): [string, string] => [n.id, from])]),
  }
}

/** Takes away what was unfolded from a card, and whatever was unfolded from that. */
export function fold(view: View, id: string): View {
  const gone = new Set<string>()
  for (const [visitor, from] of view.visitors) if (from === id || gone.has(from)) gone.add(visitor)
  const links = view.known.relationships.filter((r) => gone.has(r.from) || gone.has(r.to)).map((r) => r.id)
  const left = <T>(all: Map<string, T>) => new Map([...all].filter(([key]) => !gone.has(key)))
  return {
    ...view, visitors: left(view.visitors), sizes: left(view.sizes), layout: view.layout && without(view.layout, gone),
    open: view.open.difference(new Set([...gone, ...links])),
  }
}

/** Opens what is closed, and closes what is open. */
export const toggle = (view: View, id: string): View => ({ ...view, open: view.open.symmetricDifference(new Set([id])) })
export const closeAll = (view: View): View => (view.open.size ? { ...view, open: new Set() } : view)
export const measure = (view: View, sizes: Map<string, Size>): View => ({ ...view, sizes: merged(view.sizes, sizes) })
