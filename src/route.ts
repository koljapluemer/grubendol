// How links run between the cards: as gentle curves that go around other cards, with their labels where there is room.
// ELK's radial algorithm only places cards. It ignores links outside its tree and doesn't route any, so that is done here.

export type Point = { x: number; y: number }
export type Size = { width: number; height: number }
export type Box = Point & Size
export type Line = { id: string; from: string; to: string; label: Size }
/** A quadratic curve from `start` to `end`, bent towards `control`, with the middle of its label at `label`. */
export type Route = { start: Point; control: Point; end: Point; label: Point }

export const centerOf = (b: Box): Point => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 })
const around = (c: Point, { width, height }: Size): Box => ({ x: c.x - width / 2, y: c.y - height / 2, width, height })
const inside = (p: Point, b: Box, gap = 0) => p.x > b.x - gap && p.x < b.x + b.width + gap && p.y > b.y - gap && p.y < b.y + b.height + gap
const overlap = (a: Box, b: Box, gap: number) =>
  a.x < b.x + b.width + gap && b.x < a.x + a.width + gap && a.y < b.y + b.height + gap && b.y < a.y + a.height + gap
const mix = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
const side = (a: Point, b: Point, p: Point) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)
const cross = (a: Point, b: Point, c: Point, d: Point) => side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0

/** Whether the straight line from a to b touches a box. */
function touches(a: Point, b: Point, box: Box, gap = 0) {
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

const HIT = 5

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

/** How far a curve may bend, as a share of its length. Never 0, so that links look alike. */
const BENDS = [0.08, 0.16, 0.26, 0.38, 0.52, 0.7].flatMap((b) => [b, -b])
const STEPS = 16

type Curve = Omit<Route, 'label'> & { points: Point[]; bounds: Box; length: number }
const at = ({ start, control, end }: Omit<Route, 'label'>, t: number) => mix(mix(start, control, t), mix(control, end, t), t)

/** The curve between the middles of two cards, cut off where it leaves the first and reaches the second. */
function curve(from: Box, to: Box, bend: number): Curve {
  const [a, b] = [centerOf(from), centerOf(to)]
  // The control point is twice as far out as the curve gets.
  const c = { x: (a.x + b.x) / 2 - (b.y - a.y) * bend * 2, y: (a.y + b.y) / 2 + (b.x - a.x) * bend * 2 }
  const whole = { start: a, control: c, end: b }
  const edge = (box: Box, out: number, into: number) => {
    for (let i = 0; i < 20; i++) { const t = (out + into) / 2; if (inside(at(whole, t), box)) into = t; else out = t }
    return out
  }
  const [t, u] = [edge(from, 0.5, 0), edge(to, 0.5, 1)]
  const [start, end] = [at(whole, t), at(whole, u)]
  const cut = { start, control: mix(mix(a, c, t), mix(c, b, t), u), end }
  const points = Array.from({ length: STEPS + 1 }, (_, i) => at(cut, i / STEPS))
  const [xs, ys] = [points.map((p) => p.x), points.map((p) => p.y)]
  const [x, y] = [Math.min(...xs), Math.min(...ys)]
  return { ...cut, points, bounds: { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y }, length: Math.hypot(end.x - start.x, end.y - start.y) }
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
 * The cost says how hard the result is to read, to compare placements by.
 */
export function route(boxes: Map<string, Box>, lines: Line[]): { routes: Map<string, Route>; cost: number } {
  const options = lines.map(({ from, to }) => BENDS.map((bend) => {
    const c = curve(boxes.get(from)!, boxes.get(to)!, bend)
    let cost = Math.abs(bend) * 8
    for (const [id, box] of boxes) {
      if (id === from || id === to || !overlap(c.bounds, box, GAP)) continue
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
  for (const i of lines.map((_, i) => i).sort((a, b) => chosen[a].c.length - chosen[b].c.length)) {
    let least = Infinity
    for (let t = 0.14; t < 0.87; t += 0.04) {
      const box = around(at(chosen[i].c, t), lines[i].label)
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
  const routes = new Map(lines.map((l, i) => {
    const { start, control, end } = chosen[i].c
    return [l.id, { start, control, end, label: centerOf(labels.get(i)!) }]
  }))
  return { routes, cost: sum }
}
const GAP = 10
