// Where the cards go: the question in the middle and everything else on rings around it.
import { addTo } from './collect.ts'
import type { Neighbourhood } from './store.ts'
import { boxAround, centerOf, overlap, type Box, type Point, type Size } from './geometry.ts'
import { route, tangle, type Line, type Route } from './route.ts'
import { isLine, lineOf, pairsOf, withHubs } from './hub.ts'
import { outward, type Side } from './stub.ts'

/**
 * Rings are placed as a tree, but a card can be linked to several others. So each card gets one parent that decides its place,
 * and all of its links are still drawn. A missing parent means the middle, one ring further out.
 */
export function parentsIn({ question, nodes, joints, evidence }: Neighbourhood) {
  const linked = new Map<string, Set<string>>(nodes.map((n) => [n.id, new Set()]))
  for (const r of joints.flatMap(pairsOf)) { linked.get(r.from)!.add(r.to); linked.get(r.to)!.add(r.from) }
  const parents = new Map<string, string | undefined>()
  const atMiddle = linked.get(question.id)!

  let ring = nodes.filter((n) => n.type === 'assertion' && !evidence.has(n.id) && atMiddle.has(n.id)).map((n) => n.id)
  for (const id of ring) parents.set(id, question.id)
  let left = nodes.map((n) => n.id).filter((id) => id !== question.id && !parents.has(id))
  for (let first = true; left.length && (first || ring.length); first = false) {
    const children = new Map(ring.map((id) => [id, 0]))
    const options = (id: string) => ring.filter((p) => linked.get(id)!.has(p))
    const next = left.filter((id) => options(id).length || (first && atMiddle.has(id)))
    // Those with the least choice go first, and the others then even out the number of children.
    for (const id of next.toSorted((a, b) => options(a).length - options(b).length)) {
      const parent = options(id).sort((a, b) => children.get(a)! - children.get(b)!)[0]
      if (parent) children.set(parent, children.get(parent)! + 1)
      parents.set(id, parent)
    }
    ring = next
    left = left.filter((id) => !parents.has(id))
  }
  return parents
}

/** Each card's parent. The order decides how siblings are arranged around theirs. */
type Tree = Map<string, string | undefined>
/** Gives every card in the tree, and the one in the middle, a place. */
export type Place = (middle: string, tree: Tree, sizes: Map<string, Size>) => Map<string, Box> | Promise<Map<string, Box>>

/** How far out the first ring is at least, with room for a link and its label. */
export const firstRadius = (middle: Size) => (middle.width + middle.height) / 2 + 190

/** The ring each card is on, and the angle it is at: each gets a slice as wide as the cards at its outer end need. */
function slices(middle: string, tree: Tree, sizes: Map<string, Size>) {
  const children = new Map<string, string[]>()
  for (const [id, parent] of tree) addTo(children, parent ?? middle, id)
  const widths = new Map<string, number>()
  const widthOf = (id: string): number => {
    const { width, height } = sizes.get(id)!
    const all = children.get(id)?.reduce((sum, c) => sum + widthOf(c), 0) ?? Math.hypot(width, height)
    widths.set(id, all)
    return all
  }
  const slice = (2 * Math.PI) / widthOf(middle)
  const found = new Map<string, { ring: number; angle: number }>()
  const put = (id: string, ring: number, from: number) => {
    found.set(id, { ring, angle: (from + widths.get(id)! / 2) * slice })
    for (const c of children.get(id) ?? []) {
      put(c, ring + (id === middle && tree.get(c) === undefined ? 2 : 1), from)
      from += widths.get(c)!
    }
  }
  put(middle, 0, 0)
  return found
}

const onRing = (angle: number, radius: number, size: Size) => boxAround({ x: Math.cos(angle) * radius, y: Math.sin(angle) * radius }, size)

/** Where cards are if the rings have these radii. Fast enough to try thousands of trees, but cards may overlap. */
const sketch = (middle: string, tree: Tree, sizes: Map<string, Size>, radii: number[]) =>
  new Map([...slices(middle, tree, sizes)].map(([id, { ring, angle }]) => [id, onRing(angle, radii[ring], sizes.get(id)!)]))

/** Space between cards on the same ring, and between rings, where links need room for their labels. */
const SPACE = 40
const BETWEEN = 130

/** Makes each ring just wide enough that its cards cover neither each other nor those further in. */
export const placeOnRings: Place = (middle, tree, sizes) => {
  const rings: { id: string; angle: number }[][] = []
  for (const [id, { ring, angle }] of slices(middle, tree, sizes)) (rings[ring] ??= []).push({ id, angle })
  const boxes = new Map([[middle, onRing(0, 0, sizes.get(middle)!)]])
  let radius = 0
  for (const ring of rings.slice(1)) {
    radius += radius ? SPACE : firstRadius(sizes.get(middle)!)
    for (;; radius += SPACE / 2) {
      const placed = (ring ?? []).map(({ id, angle }): [string, Box] => [id, onRing(angle, radius, sizes.get(id)!)])
      const inner = [...boxes.values()]
      if (placed.some(([, b], i) => inner.some((o) => overlap(b, o, BETWEEN)) || placed.slice(0, i).some(([, o]) => overlap(b, o, SPACE)))) continue
      for (const [id, b] of placed) boxes.set(id, b)
      break
    }
  }
  return boxes
}

/** Always gives the same numbers, so that the same records always look the same. */
function dice(seed: number) {
  return (below: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return Math.floor((seed / 2 ** 32) * below)
  }
}

export type Layout = {
  /** The middle of the question. */
  middle: Point
  boxes: Map<string, Box>
  /** The links by id, with the size of their labels. */
  lines: Map<string, Line>
  routes: Map<string, Route>
  /** Where the stubs are, for the cards that are linked to more than is shown. */
  sides: Map<string, Side>
}

/** How many searches to run. The time for each grows with the square of the number of links, so large graphs get fewer or none. */
const startsFor = (links: number) => Math.min(5, Math.floor(1e5 / links ** 2))

/**
 * Where every card and link goes. The links outside the tree have no say in where cards go, so this tries many trees with
 * other orders and parents, places the most promising ones, and keeps the one that is easiest to read.
 */
export async function radial(hood: Neighbourhood, sizeOf: (id: string) => Size, labelSizeOf: (id: string) => Size, place: Place): Promise<Layout> {
  const sizes = new Map(hood.nodes.map((n) => [n.id, sizeOf(n.id)]))
  const lines = hood.joints.filter(isLine).map((j) => lineOf(j, labelSizeOf(j.id)))
  const hubs = hood.joints.filter((j) => !isLine(j))
  // Plates get their place last, but the cards they connect should be close to each other.
  const pulls = [...lines, ...hubs.flatMap(pairsOf)]
  const middle = hood.question.id
  const first = parentsIn(hood)
  const boxes = await place(middle, first, sizes)
  let best = { boxes, ...route(boxes, lines) }
  const done = (): Layout => {
    const { boxes, routes } = best, center = centerOf(boxes.get(middle)!)
    const stubs = new Set(hood.beyond.flatMap((j) => j.cards).filter((id) => boxes.has(id)))
    return withHubs({ middle: center, boxes, routes, lines: new Map(lines.map((l) => [l.id, l])), sides: new Map([...stubs].map((id) => [id, outward(boxes.get(id)!, center)])) }, hubs, labelSizeOf)
  }
  if (!tangle(boxes, pulls)) return done()

  const ringOf = new Map([[middle, 0]])
  for (const [id, parent] of first) ringOf.set(id, parent ? ringOf.get(parent)! + 1 : 2)
  const radii: number[] = []
  for (const [id, ring] of ringOf) {
    const [a, b] = [centerOf(boxes.get(id)!), centerOf(boxes.get(middle)!)]
    radii[ring] = Math.hypot(a.x - b.x, a.y - b.y)
  }
  const choices = new Map<string, string[]>()
  for (const [id, parent] of first) if (parent) choices.set(id, [...ringOf.keys()].filter((p) =>
    ringOf.get(p) === ringOf.get(id)! - 1 && pulls.some((l) => (l.from === id && l.to === p) || (l.to === id && l.from === p))))

  const ids = [...first.keys()]
  const tries = Math.min(1500, Math.ceil(1e6 / (pulls.length * (pulls.length / 2 + ids.length))))
  for (let start = 1; start <= startsFor(pulls.length); start++) {
    const roll = dice(start)
    let tree = first
    let cost = tangle(sketch(middle, tree, sizes, radii), pulls)
    for (let i = 0; i < tries && cost; i++) {
      const id = ids[roll(ids.length)], options = choices.get(id)
      const entries = [...tree].filter(([other]) => other !== id)
      entries.splice(roll(ids.length), 0, [id, options && roll(2) ? options[roll(options.length)] : tree.get(id)])
      const next: Tree = new Map(entries)
      const found = tangle(sketch(middle, next, sizes, radii), pulls)
      if (found <= cost) [tree, cost] = [next, found]
    }
    const boxes = await place(middle, tree, sizes)
    const found = { boxes, ...route(boxes, lines) }
    if (found.cost < best.cost) best = found
  }
  return done()
}
