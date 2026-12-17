// Points and boxes, and how they and the straight lines between them lie to each other.

export type Point = { x: number; y: number }
export type Size = { width: number; height: number }
export type Box = Point & Size

export const centerOf = (b: Box): Point => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 })
export const boxAround = (c: Point, { width, height }: Size): Box => ({ x: c.x - width / 2, y: c.y - height / 2, width, height })
export const inside = (p: Point, b: Box, gap = 0) => p.x > b.x - gap && p.x < b.x + b.width + gap && p.y > b.y - gap && p.y < b.y + b.height + gap
export const overlap = (a: Box, b: Box, gap: number) =>
  a.x < b.x + b.width + gap && b.x < a.x + a.width + gap && a.y < b.y + b.height + gap && b.y < a.y + a.height + gap
export const mix = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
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
