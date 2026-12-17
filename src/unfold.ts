// Room for what is added to a graph that is already laid out: the small stubs that say how much more a card is linked to,
// and the cards that show when one is unfolded. Nothing that is already there moves, so folding brings back the same picture.
import type { Layout } from './layout.ts'
import { boxAround, centerOf, cross, HIT, overlap, route, runsBehind, touches, type Box, type Line, type Point, type Route, type Size } from './route.ts'

export const SIDES = ['right', 'left', 'bottom', 'top'] as const
export type Side = typeof SIDES[number]

/** Stubs and the buttons that open cards grow up to twice their size as the view zooms out, so that they can still be seen and hit. */
export const controlScale = (zoom: number) => Math.min(2, Math.max(1, 0.7 / zoom))
/** Room for a stub at its largest, and how far it then is from its card. That is twice what style.css says. */
const STUB = { width: 64, height: 44 }
const AWAY = 24

function stubBox(card: Box, side: Side): Box {
  const { x, y } = centerOf(card)
  const [across, down] = [card.width / 2 + AWAY + STUB.width / 2, card.height / 2 + AWAY + STUB.height / 2]
  return boxAround({ x: x + (side === 'right' ? across : side === 'left' ? -across : 0), y: y + (side === 'bottom' ? down : side === 'top' ? -down : 0) }, STUB)
}

const labelsIn = ({ routes, lines }: Layout) => [...routes].map(([id, r]) => boxAround(r.label, lines.get(id)!.label))

const covers = (box: Box, taken: Box[]) => taken.some((b) => overlap(b, box, 2))

/** The side that points away from the middle, where the rings leave room for a stub. */
const outward = (card: Box, middle: Point): Side => {
  const { x, y } = centerOf(card)
  if (Math.abs(x - middle.x) >= Math.abs(y - middle.y)) return x < middle.x ? 'left' : 'right'
  return y < middle.y ? 'top' : 'bottom'
}

/** The side where the stub of an unfolded card covers the least, as that card may sit in any gap. */
function sideFor(card: Box, taken: Box[], routes: Route[], middle: Point): Side {
  const cost = (side: Side) => {
    const box = stubBox(card, side), at = centerOf(box)
    return taken.filter((b) => overlap(b, box, 2)).length * 4 * HIT
      + routes.filter((r) => runsBehind(r, box)).length * HIT
      - Math.hypot(at.x - middle.x, at.y - middle.y) / 1000
  }
  return SIDES.map((s) => ({ s, cost: cost(s) })).reduce((a, b) => (b.cost < a.cost ? b : a)).s
}

/** Where the stubs of these cards go. */
export const stubSides = ({ boxes }: Layout, ids: string[], middle: Point) => new Map(ids.map((id) => [id, outward(boxes.get(id)!, middle)]))

const ANGLES = 24
const STEP = 40
/** Space between an added card and everything else. */
const GAP = 28
/** How much further away a card may be to avoid one crossing. */
const DETOUR = 150

/**
 * Places each added card near the one it was unfolded from, where it covers nothing and its links cross little, and
 * routes the added links. Those with a `stub` need room for that too. `grown` has the boxes of cards that are larger than usual because their details are open.
 */
export function extend(layout: Layout, added: { id: string; from: string; size: Size; stub: boolean }[], links: Line[], sides: Map<string, Side>, grown: Map<string, Box>, middle: Point): { layout: Layout; sides: Map<string, Side> } {
  const boxes = new Map(layout.boxes)
  const stubs = new Map(sides)
  const stubBoxes = new Map([...sides].filter(([id]) => boxes.has(id)).map(([id, side]): [string, Box] => [`stub ${id}`, stubBox(boxes.get(id)!, side)]))
  const lines = new Map([...layout.lines, ...links.map((l): [string, Line] => [l.id, l])])
  const taken = [...boxes.values(), ...grown.values(), ...labelsIn(layout), ...stubBoxes.values()]
  const routes = [...layout.routes.values()]

  for (const { id, from, size, stub } of added) {
    const start = centerOf(boxes.get(from)!)
    const placed = [...lines.values()].filter((l) => boxes.has(l.from) && boxes.has(l.to))
      .map((l) => ({ ...l, a: centerOf(boxes.get(l.from)!), b: centerOf(boxes.get(l.to)!) }))
    const ends = links.filter((l) => l.from === id || l.to === id).map((l) => (l.from === id ? l.to : l.from)).filter((end) => boxes.has(end))
    const tangled = (box: Box) => {
      let cost = routes.filter((r) => runsBehind(r, box)).length * HIT
      for (const end of ends) {
        const [a, b] = [centerOf(box), centerOf(boxes.get(end)!)]
        for (const [other, o] of boxes) if (other !== end && touches(a, b, o)) cost += HIT
        for (const l of placed) if (l.from !== end && l.to !== end && cross(a, b, l.a, l.b)) cost++
      }
      return cost
    }
    let best: Box | undefined
    let least = Infinity
    // There is always room further out, and nothing further out than the cost of the best place can be better.
    for (let r = STEP * 3; r / DETOUR < least; r += STEP) {
      for (let i = 0; i < ANGLES; i++) {
        const angle = (2 * Math.PI * i) / ANGLES
        const box = boxAround({ x: start.x + Math.cos(angle) * r, y: start.y + Math.sin(angle) * r }, size)
        if (taken.some((b) => overlap(b, box, GAP)) || (stub && SIDES.every((side) => covers(stubBox(box, side), taken)))) continue
        const cost = r / DETOUR + tangled(box)
        if (cost < least) [best, least] = [box, cost]
      }
    }
    boxes.set(id, best!)
    if (stub) {
      const side = sideFor(best!, taken, routes, middle), box = stubBox(best!, side)
      stubs.set(id, side)
      stubBoxes.set(`stub ${id}`, box)
      taken.push(box)
    }
    taken.push(best!)
  }
  const { routes: routed } = route(new Map([...boxes, ...stubBoxes]), [...lines.values()], layout.routes)
  return { layout: { boxes, lines, routes: routed }, sides: stubs }
}

/** The layout without some cards and their links. */
export function without({ boxes, routes, lines }: Layout, gone: Set<string>): Layout {
  const left = new Map([...lines].filter(([, l]) => !gone.has(l.from) && !gone.has(l.to)))
  return {
    boxes: new Map([...boxes].filter(([id]) => !gone.has(id))), lines: left,
    routes: new Map([...routes].filter(([id]) => left.has(id))),
  }
}
