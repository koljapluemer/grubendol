// How links run between the cards: as gentle curves that go around other cards, with their labels where there is room.
// ELK's radial algorithm only places cards. It ignores links outside its tree and doesn't route any, so that is done here.

export type Point = { x: number; y: number }
export type Size = { width: number; height: number }
export type Box = Point & Size
export type Line = { id: string; from: string; to: string; label: Size }
/** A quadratic curve from `start` to `end`, bent towards `control`, with the middle of its label at `label`. */
export type Route = { start: Point; control: Point; end: Point; label: Point }

export const centerOf = (b: Box): Point => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 })
export const boxAround = (c: Point, { width, height }: Size): Box => ({ x: c.x - width / 2, y: c.y - height / 2, width, height })
const inside = (p: Point, b: Box, gap = 0) => p.x > b.x - gap && p.x < b.x + b.width + gap && p.y > b.y - gap && p.y < b.y + b.height + gap
export const overlap = (a: Box, b: Box, gap: number) =>
  a.x < b.x + b.width + gap && b.x < a.x + a.width + gap && a.y < b.y + b.height + gap && b.y < a.y + a.height + gap
const mix = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
const side = (a: Point, b: Point, p: Point) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)
export const cross = (a: Point, b: Point, c: Point, d: Point) => side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0

/** Whether the straight line from a to b touches a box. */
export function touches(a: Point, b: Point, box: Box, gap = 0) {
  let [enter, leave] = [0, 1]
  for (const [start, delta, low, high] of [
    [a.x, b.x - a.x, box.x - gap, box.x + box.width + gap], [a.y, b.y - a.y, box.y - gap, box.y + box.height + gap],
  ]) {
    if (!delta) { if (start < low || start > high) return false; continue }
    const [t, u] = [(low - start) / delta, (high - start) / delta]
    enter = Math.max(enter, Math.min(t, u))
    leave = Math.min(leave, Math.max(t, u))
  }
  return enter < leave
}

export const HIT = 5

/** How hard a placement is to read with straight links: how often links cross, and worse, run behind a card. */
export function tangle(boxes: Map<string, Box>, lines: Pick<Line, 'from' | 'to'>[]) {
  const ends = lines.map((l) => [centerOf(boxes.get(l.from)!), centerOf(boxes.get(l.to)!)])
  let cost = 0
  lines.forEach((l, i) => {
    const [a, b] = ends[i]
    for (const [id, box] of boxes) if (id !== l.from && id !== l.to && touches(a, b, box)) cost += HIT
    for (let j = 0; j < i; j++) {
      const m = lines[j]
      if (m.from !== l.from && m.from !== l.to && m.to !== l.from && m.to !== l.to && cross(a, b, ends[j][0], ends[j][1])) cost++
    }
  })
  return cost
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

function drawn(bow: Bow): Curve {
  const { start, end } = bow
  const points = Array.from({ length: STEPS + 1 }, (_, i) => at(bow, i / STEPS))
  const [xs, ys] = [points.map((p) => p.x), points.map((p) => p.y)]
  const [x, y] = [Math.min(...xs), Math.min(...ys)]
  return { start, control: bow.control, end, points, bounds: { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y }, length: Math.hypot(end.x - start.x, end.y - start.y) }
}

/** How much two curves get in each other's way. Running alongside each other is worse than crossing. */
function clash(a: Curve, b: Curve, joined: boolean) {
  if (!overlap(a.bounds, b.bounds, CLOSE)) return 0
  let cost = 0
  for (let i = 1; i <= STEPS; i++) {
    const p = a.points[i - 1], q = a.points[i]
    const left = Math.min(p.x, q.x) - CLOSE, right = Math.max(p.x, q.x) + CLOSE, top = Math.min(p.y, q.y) - CLOSE, bottom = Math.max(p.y, q.y) + CLOSE
    const o = b.bounds
    if (o.x > right || o.x + o.width < left || o.y > bottom || o.y + o.height < top) continue
    for (let j = 1; j <= STEPS; j++) {
      const r = b.points[j - 1], s = b.points[j]
      if ((r.x > right && s.x > right) || (r.x < left && s.x < left) || (r.y > bottom && s.y > bottom) || (r.y < top && s.y < top)) continue
      if (cross(p, q, r, s)) cost += 1
      const [dx, dy, ex, ey] = [q.x - p.x, q.y - p.y, s.x - r.x, s.y - r.y]
      const [pq, rs] = [Math.hypot(dx, dy), Math.hypot(ex, ey)]
      const m = mix(p, q, 0.5)
      const along = ((m.x - r.x) * ex + (m.y - r.y) * ey) / (rs * rs)
      // Links to the same card have to come together somewhere.
      if (along >= 0 && along < 1 && Math.abs(side(r, s, m)) / rs < CLOSE && Math.abs(dx * ex + dy * ey) > 0.95 * pq * rs) cost += joined ? 0.3 : 0.6
    }
  }
  return cost
}
const CLOSE = 12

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
  const joined = (l: Line, m: Line) => l.from === m.from || l.from === m.to || l.to === m.from || l.to === m.to
  const chosen = options.map((o) => o.reduce((a, b) => (b.cost < a.cost ? b : a)))
  // Each link in turn takes the best bend given all others, until that changes nothing.
  for (let pass = 0, changed = true; changed && pass < 4; pass++) {
    changed = false
    lines.forEach((l, i) => {
      let [best, least] = [chosen[i], Infinity]
      for (const option of options[i]) {
        let total = option.cost
        for (let j = 0; j < lines.length && total < least; j++) {
          if (j !== i) total += clash(option.c, chosen[j].c, joined(l, lines[j]))
        }
        if (total < least) [best, least] = [option, total]
      }
      if (best !== chosen[i]) { chosen[i] = best; changed = true }
    })
  }

  let sum = 0
  chosen.forEach(({ c, cost }, i) => {
    sum += cost
    for (let j = 0; j < i; j++) sum += clash(c, chosen[j].c, joined(lines[i], lines[j]))
  })

  // Short links have the least room for a label, so they choose first.
  const labels = new Map<number, Box>()
  lines.forEach((l, i) => { if (settled.has(l.id)) labels.set(i, boxAround(settled.get(l.id)!.label, l.label)) })
  for (const i of lines.map((_, i) => i).filter((i) => !labels.has(i)).sort((a, b) => chosen[a].c.length - chosen[b].c.length)) {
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
    return [l.id, { start, control, end, label: centerOf(labels.get(i)!) }]
  }))
  return { routes, cost: sum }
}
const GAP = 10
