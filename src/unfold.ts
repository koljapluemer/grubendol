// Room for the cards that show when one is unfolded, and for their stubs, in a graph that is already laid out.
// Nothing that is already there moves, so folding brings back the same picture.
import type { Layout } from './layout.ts'
import { boxAround, centerOf, overlap, type Box, type Point, type Size } from './geometry.ts'
import { HIT, route, runsBehind, straight, tangleOf, type Line } from './route.ts'
import { SIDES, stubBox } from './stub.ts'

const ANGLES = 24
const STEP = 40
/** Space between an added card and everything else. */
const GAP = 28
/** How much further away a card may be to avoid one crossing. */
const DETOUR = 150

/** Something to add, and the card it was unfolded from or the point it should be near. Those with a `stub` need room for that too. */
export type Added = { id: string; size: Size; stub: boolean } & ({ from: string } | { near: Point })

/**
 * Places each added card near the one it was unfolded from, where it covers nothing and its links cross little, and
 * routes the added links. `grown` has the boxes of cards that are larger than usual because their details are open.
 */
export function extend(layout: Layout, added: Added[], links: Line[], grown: Map<string, Box>): Layout {
  const boxes = new Map(layout.boxes)
  const sides = new Map(layout.sides)
  const lines = new Map([...layout.lines, ...links.map((l): [string, Line] => [l.id, l])])
  const stubBoxes = new Map([...sides].map(([id, side]): [string, Box] => [`stub ${id}`, stubBox(boxes.get(id)!, side)]))
  // The legs of plates have no label.
  const labels = [...layout.routes].filter(([id]) => layout.lines.get(id)!.label.width).map(([id, r]) => boxAround(r.label, layout.lines.get(id)!.label))
  const taken = [...boxes.values(), ...grown.values(), ...labels, ...stubBoxes.values()]
  const behind = (box: Box) => [...layout.routes.values()].filter((r) => runsBehind(r, box)).length
  const freeSides = (card: Box) => SIDES.filter((side) => !taken.some((b) => overlap(b, stubBox(card, side), 2)))

  for (const { id, size, stub, ...place } of added) {
    const start = 'near' in place ? place.near : centerOf(boxes.get(place.from)!)
    const placed = [...lines.values()].filter((l) => boxes.has(l.from) && boxes.has(l.to)).map((l) => straight(boxes, l))
    const ends = links.flatMap((l) => (l.from === id ? [l.to] : l.to === id ? [l.from] : [])).filter((end) => boxes.has(end))
    const tangled = (box: Box) => ends.reduce((sum, end) =>
      sum + tangleOf({ from: id, to: end, a: centerOf(box), b: centerOf(boxes.get(end)!) }, boxes, placed), behind(box) * HIT)
    const closest = 'near' in place ? 0 : STEP * 3
    let best: Box | undefined
    let least = Infinity
    // There is always room further out, and nothing further out than the cost of the best place can be better.
    for (let r = closest; r / DETOUR < least; r += STEP) {
      for (let i = 0; i < ANGLES; i++) {
        const angle = (2 * Math.PI * i) / ANGLES
        const box = boxAround({ x: start.x + Math.cos(angle) * r, y: start.y + Math.sin(angle) * r }, size)
        if (taken.some((b) => overlap(b, box, GAP)) || (stub && !freeSides(box).length)) continue
        const cost = r / DETOUR + tangled(box)
        if (cost < least) [best, least] = [box, cost]
      }
    }
    const card = best!
    boxes.set(id, card)
    if (stub) {
      // The card may sit in any gap, so its stub goes where the fewest links pass, and if possible away from the middle.
      const cost = (box: Box) => behind(box) - Math.hypot(centerOf(box).x - layout.middle.x, centerOf(box).y - layout.middle.y) / 1e5
      const side = freeSides(card).reduce((a, b) => (cost(stubBox(card, b)) < cost(stubBox(card, a)) ? b : a))
      sides.set(id, side)
      stubBoxes.set(`stub ${id}`, stubBox(card, side))
      taken.push(stubBox(card, side))
    }
    taken.push(card)
  }
  const { routes } = route(new Map([...boxes, ...stubBoxes]), [...lines.values()], layout.routes)
  return { middle: layout.middle, boxes, lines, routes, sides }
}

/** The layout without some cards and their links. */
export function without({ middle, boxes, lines, routes, sides }: Layout, gone: Set<string>): Layout {
  const left = new Map([...lines].filter(([, l]) => !gone.has(l.from) && !gone.has(l.to)))
  return {
    middle, boxes: new Map([...boxes].filter(([id]) => !gone.has(id))), lines: left,
    routes: new Map([...routes].filter(([id]) => left.has(id))), sides: new Map([...sides].filter(([id]) => !gone.has(id))),
  }
}
