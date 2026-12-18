// How links run between the cards: as gentle curves that go around other cards, with their labels where there is room.
// Placing the cards doesn't take the links outside its tree into account, and says nothing about how links run, so that is done here.
import { boxAround, centerOf, cross, inside, mix, overlap, touches, type Box, type Point, type Size } from './geometry.ts'

export type Line = { id: string; from: string; to: string; label: Size }
/** A quadratic curve from `start` to `end`, bent towards `control`, with the middle of its label at `label`. */
export type Route = { start: Point; control: Point; end: Point; label: Point }

/** How much worse it is to run behind a card than to cross another link. */
export const HIT = 5

type Ends = Pick<Line, 'from' | 'to'>
/** A link as a straight line between the middles of its cards. */
export type Straight = Ends & { a: Point; b: Point }
export const straight = (boxes: Map<string, Box>, { from, to }: Ends): Straight => ({ from, to, a: centerOf(boxes.get(from)!), b: centerOf(boxes.get(to)!) })

/** How hard one straight link is to read: how often it crosses the first `count` others, and worse, runs behind a card. */
export function tangleOf({ from, to, a, b }: Straight, boxes: Map<string, Box>, others: Straight[], count = others.length) {
  let cost = 0
  for (const [id, box] of boxes) if (id !== from && id !== to && touches(a, b, box)) cost += HIT
  for (let i = 0; i < count; i++) {
    const o = others[i]
    if (o.from !== from && o.from !== to && o.to !== from && o.to !== to && cross(a, b, o.a, o.b)) cost++
  }
  return cost
}

/** The same for all links of a placement, with each crossing counted once. */
export function tangle(boxes: Map<string, Box>, lines: Ends[]) {
  const all = lines.map((l) => straight(boxes, l))
  return all.reduce((sum, l, i) => sum + tangleOf(l, boxes, all, i), 0)
}

/** Whether a routed link runs behind a box. */
export const runsBehind = (route: Route, box: Box) => {
  const { points, bounds } = drawn(route)
  return overlap(bounds, box, 0) && points.some((p, i) => i > 0 && touches(points[i - 1], p, box))
}

/** How far a curve may bend, as a share of its length. Never 0, so that links look alike. */
const BENDS = [0.08, 0.16, 0.26, 0.38, 0.52, 0.7].flatMap((b) => [b, -b])
const STEPS = 16

type Curve = Bow & { points: Point[]; bounds: Box; length: number }
const at = ({ start, control, end }: Bow, t: number) => mix(mix(start, control, t), mix(control, end, t), t)

/** The curve between the middles of two cards, cut off where it leaves the first and reaches the second. */
function curve(from: Box, to: Box, bend: number): Curve {
  const [a, b] = [centerOf(from), centerOf(to)]
  // The control point is twice as far out as the curve gets.
  const c = { x: (a.x + b.x) / 2 - (b.y - a.y) * bend * 2, y: (a.y + b.y) / 2 + (b.x - a.x) * bend * 2 }
  return drawn(cut({ start: a, control: c, end: b }, from, to))
}

type Bow = Omit<Route, 'label'>

/** The part of a curve between two boxes, which it has to start and end in. */
function cut(whole: Bow, from?: Box, to?: Box): Bow {
  const { start: a, control: c, end: b } = whole
  const edge = (box: Box, out: number, into: number) => {
    for (let i = 0; i < 20; i++) { const t = (out + into) / 2; if (inside(at(whole, t), box)) into = t; else out = t }
    return out
  }
  const [t, u] = [from ? edge(from, 0.5, 0) : 0, to ? edge(to, 0.5, 1) : 1]
  return { start: at(whole, t), control: mix(mix(a, c, t), mix(c, b, t), u), end: at(whole, u) }
}

/** Shortens a link whose cards have grown since it was routed, so that its arrow isn't covered. */
export function shorten(route: Route, from: Box, to: Box): Route {
  const grown = (p: Point, box: Box) => (inside(p, box) && !inside(at(route, 0.5), box) ? box : undefined)
  const [start, end] = [grown(route.start, from), grown(route.end, to)]
  return start || end ? { ...cut(route, start, end), label: route.label } : route
}

/** The two parts of a link, from its ends to its label. Each is given from the card inwards. */
export function halves(route: Route): { card: Point; control: Point; plate: Point }[] {
  let t = 0.5, least = Infinity
  for (let u = 0.1; u < 0.91; u += 0.01) {
    const p = at(route, u), away = Math.hypot(p.x - route.label.x, p.y - route.label.y)
    if (away < least) [t, least] = [u, away]
  }
  const { start, control, end } = route, plate = at(route, t)
  return [{ card: start, control: mix(start, control, t), plate }, { card: end, control: mix(control, end, t), plate }]
}

function drawn(bow: Bow): Curve {
  const { start, end } = bow
  const points = Array.from({ length: STEPS + 1 }, (_, i) => at(bow, i / STEPS))
  const [xs, ys] = [points.map((p) => p.x), points.map((p) => p.y)]
  const [x, y] = [Math.min(...xs), Math.min(...ys)]
  return { start, control: bow.control, end, points, bounds: { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y }, length: Math.hypot(end.x - start.x, end.y - start.y) }
}

/** How often two curves cross. */
function crossings(a: Curve, b: Curve) {
  if (!overlap(a.bounds, b.bounds, 0)) return 0
  let cost = 0
  for (let i = 1; i <= STEPS; i++) {
    const p = a.points[i - 1], q = a.points[i]
    const left = Math.min(p.x, q.x), right = Math.max(p.x, q.x), top = Math.min(p.y, q.y), bottom = Math.max(p.y, q.y)
    const o = b.bounds
    if (o.x > right || o.x + o.width < left || o.y > bottom || o.y + o.height < top) continue
    for (let j = 1; j <= STEPS; j++) {
      const r = b.points[j - 1], s = b.points[j]
      if ((r.x > right && s.x > right) || (r.x < left && s.x < left) || (r.y > bottom && s.y > bottom) || (r.y < top && s.y < top)) continue
      if (cross(p, q, r, s)) cost += 1
    }
  }
  return cost
}

/**
 * Bends every link so that it avoids cards and other links as well as it can, and finds room for its label.
 * The cost says how hard the result is to read, to compare placements by. Links that are `settled` stay as they are.
 */
export function route(boxes: Map<string, Box>, lines: Line[], settled = new Map<string, Route>()): { routes: Map<string, Route>; cost: number } {
  const options = lines.map(({ id, from, to }) => settled.has(id) ? [{ c: drawn(settled.get(id)!), cost: 0 }] : BENDS.map((bend) => {
    const c = curve(boxes.get(from)!, boxes.get(to)!, bend)
    let cost = Math.abs(bend) * 8
    for (const [other, box] of boxes) {
      if (other === from || other === to || !overlap(c.bounds, box, GAP)) continue
      const behind = c.points.filter((p, i) => i && touches(c.points[i - 1], p, box, GAP)).length
      if (behind) cost += 4 * HIT + behind
    }
    return { c, cost }
  }))
  const chosen = options.map((o) => o.reduce((a, b) => (b.cost < a.cost ? b : a)))
  // Each link in turn takes the best bend given all others, until that changes nothing.
  for (let pass = 0, changed = true; changed && pass < 2; pass++) {
    changed = false
    lines.forEach((l, i) => {
      let [best, least] = [chosen[i], Infinity]
      for (const option of options[i]) {
        let total = option.cost
        for (let j = 0; j < lines.length && total < least; j++) {
          if (j !== i) total += crossings(option.c, chosen[j].c)
        }
        if (total < least) [best, least] = [option, total]
      }
      if (best !== chosen[i]) { chosen[i] = best; changed = true }
    })
  }

  let sum = 0
  chosen.forEach(({ c, cost }, i) => {
    sum += cost
    for (let j = 0; j < i; j++) sum += crossings(c, chosen[j].c)
  })

  // Short links have the least room for a label, so they choose first.
  const labels = new Map<number, Box>()
  lines.forEach((l, i) => { if (settled.has(l.id) && l.label.width) labels.set(i, boxAround(settled.get(l.id)!.label, l.label)) })
  for (const i of lines.map((_, i) => i).filter((i) => !labels.has(i) && lines[i].label.width).sort((a, b) => chosen[a].c.length - chosen[b].c.length)) {
    let least = Infinity
    for (let t = 0.14; t < 0.87; t += 0.04) {
      const box = boxAround(at(chosen[i].c, t), lines[i].label)
      let cost = Math.abs(t - 0.5) * 4
      for (const b of boxes.values()) if (overlap(box, b, 4)) cost += 20
      for (const b of labels.values()) if (overlap(box, b, 4)) cost += 20
      chosen.forEach(({ c }, j) => {
        if (j !== i && overlap(c.bounds, box, 0) && c.points.some((p, k) => k > 0 && touches(c.points[k - 1], p, box, 2))) cost += 2
      })
      if (cost < least) { least = cost; labels.set(i, box) }
    }
    sum += least
  }
  const routes = new Map(lines.map((l, i): [string, Route] => {
    if (settled.has(l.id)) return [l.id, settled.get(l.id)!]
    const { start, control, end } = chosen[i].c
    const label = labels.get(i)
    return [l.id, { start, control, end, label: label ? centerOf(label) : at(chosen[i].c, 0.5) }]
  }))
  return { routes, cost: sum }
}
const GAP = 10
