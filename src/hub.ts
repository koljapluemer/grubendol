// Places for the plates of hyperedges that connect more than two cards, or that lead to another hyperedge.
// One between just two cards needs none: it sits on the line between them, where layout.ts finds room for its label.
import { boxAround, centerOf, type Box, type Point, type Size } from './geometry.ts'
import type { Layout } from './layout.ts'
import type { Line } from './route.ts'
import type { Joint } from './store.ts'
import { extend } from './unfold.ts'

/** Whether a joint can be drawn as one line between two cards. */
export const isLine = (j: Joint) => j.cards.length === 2 && !j.onto
export const lineOf = (j: Joint, label: Size): Line => ({ id: j.id, from: j.from[0], to: j.to[0] ?? j.from[1], label })

/** The cards a joint holds together, two at a time, as far as that matters for where they go. */
export function pairsOf({ from, to, cards }: Joint): { from: string; to: string }[] {
  const others = to.length ? to : cards.filter((c) => !from.includes(c))
  if (others.length) return from.flatMap((a) => others.map((b) => ({ from: a, to: b })))
  return from.flatMap((a, i) => from.slice(i + 1).map((b) => ({ from: a, to: b })))
}

/** The members that a plate has legs to, with the id of each leg. */
export const legsOf = ({ id, from, to, onto }: Joint) => [...from, ...to, ...(onto ? [onto] : [])].map((member) => ({ id: `${id} to ${member}`, member }))

const NONE = { width: 0, height: 0 }

/** Adds the plates where they cover nothing, as close as possible to the middle of their members. Those that lead to others come after those. */
export function withHubs(layout: Layout, hubs: Joint[], sizeOf: (id: string) => Size, grown = new Map<string, Box>()): Layout {
  for (const j of hubs.toSorted((a, b) => a.layer - b.layer)) {
    const { onto } = j
    if (onto && !layout.boxes.has(onto)) {
      const route = layout.routes.get(onto)
      if (!route) continue
      layout = { ...layout, boxes: new Map([...layout.boxes, [onto, boxAround(route.label, layout.lines.get(onto)!.label)]]) }
    }
    const legs = legsOf(j), ends = legs.map((l) => centerOf(layout.boxes.get(l.member)!))
    const near: Point = { x: ends.reduce((sum, p) => sum + p.x, 0) / ends.length, y: ends.reduce((sum, p) => sum + p.y, 0) / ends.length }
    layout = extend(layout, [{ id: j.id, near, size: sizeOf(j.id), stub: false }], legs.map((l) => ({ id: l.id, from: l.member, to: j.id, label: NONE })), grown)
  }
  return layout
}
