// What a graph shows at the moment: what is loaded, unfolded, placed and open. Every change gives a new view, and
// nothing here knows about React or the screen. GraphView.tsx draws it.
import { difference, union } from './collect.ts'
import type { Card } from './model.ts'
import type { Size } from './geometry.ts'
import type { Layout } from './layout.ts'
import type { Joint, Neighbourhood, Surroundings } from './store.ts'
import { without } from './unfold.ts'

export type View = {
  hood: Neighbourhood
  /** Everything loaded so far. Its joints also lead to cards that aren't shown. */
  known: Surroundings
  /** The cards that were unfolded, and which card each was unfolded from. Those unfolded first come first. */
  visitors: Map<string, string>
  /** How large the cards are drawn, for those that have been drawn. */
  sizes: Map<string, Size>
  /** Missing until the cards have been measured. Unfolded cards are added once they have been, too. */
  layout?: Layout
  /** The cards and joints whose details are open. */
  open: Set<string>
}

export const viewOf = (hood: Neighbourhood): View => ({
  hood, known: { ...hood, joints: [...hood.joints, ...hood.beyond] }, visitors: new Map(), sizes: new Map(), open: new Set(),
})

export type Contents = {
  cards: Map<string, Card>
  joints: Joint[]
  /** The linked cards that aren't shown, for each card that has any. */
  beyond: Map<string, Set<string>>
}
/** Only depends on what is loaded and unfolded. */
export function contentsOf({ hood, known, visitors }: Pick<View, 'hood' | 'known' | 'visitors'>): Contents {
  const cards = new Map([...hood.nodes, ...known.nodes.filter((n) => visitors.has(n.id))].map((n) => [n.id, n]))
  const beyond = new Map<string, Set<string>>()
  for (const j of known.joints) for (const here of j.cards) if (cards.has(here)) for (const there of j.cards) {
    if (!cards.has(there)) beyond.set(here, (beyond.get(here) ?? new Set()).add(there))
  }
  return { cards, joints: known.joints.filter((j) => j.cards.every((id) => cards.has(id))), beyond }
}

/** Which cards to unfold next from one, about `count` at a time. Each comes with all that its joint needs, and a doubt about a step only after that step, so that none shows up without a link. */
export function nextFrom(view: Pick<View, 'hood' | 'known' | 'visitors'>, from: string, count: number): string[] {
  const { cards } = contentsOf(view), next = new Set<string>()
  for (const j of view.known.joints.filter((j) => j.cards.includes(from)).toSorted((a, b) => a.layer - b.layer)) {
    const missing = j.cards.filter((id) => !cards.has(id) && !next.has(id))
    if (next.size && next.size + missing.length > count) break
    for (const id of missing) next.add(id)
  }
  return [...next]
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
      nodes: joined(known.nodes, found.nodes), joints: joined(known.joints, found.joints), sources: merged(known.sources, found.sources),
      evidence: union(known.evidence, found.evidence),
      ratings: merged(known.ratings, found.ratings), ranges: merged(known.ranges, found.ranges),
      history: merged(known.history, found.history),
    },
    // Whichever card showed another first keeps it, should two be unfolded at once.
    visitors: new Map([...visitors, ...found.nodes.filter((n) => !cards.has(n.id)).map((n): [string, string] => [n.id, from])]),
  }
}

/** Takes away what was unfolded from a card, and whatever was unfolded from that. */
export function fold(view: View, id: string): View {
  const gone = new Set<string>()
  for (const [visitor, from] of view.visitors) if (from === id || gone.has(from)) gone.add(visitor)
  // Plates have a place of their own in the layout, so they have to go as well.
  const all = union(gone, view.known.joints.filter((j) => j.cards.some((c) => gone.has(c))).map((j) => j.id))
  const left = <T>(all: Map<string, T>) => new Map([...all].filter(([key]) => !gone.has(key)))
  return {
    ...view, visitors: left(view.visitors), sizes: left(view.sizes), layout: view.layout && without(view.layout, all),
    open: difference(view.open, all),
  }
}

/** Opens what is closed, and closes what is open. */
export const toggle = (view: View, id: string): View => ({ ...view, open: view.open.has(id) ? difference(view.open, new Set([id])) : union(view.open, [id]) })
export const closeAll = (view: View): View => (view.open.size ? { ...view, open: new Set() } : view)
export const measure = (view: View, sizes: Map<string, Size>): View => ({ ...view, sizes: merged(view.sizes, sizes) })
