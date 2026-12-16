// Where the cards go: the question in the middle and everything else on rings around it, placed by ELK.
import ElkConstructor, { type ElkNode } from 'elkjs/lib/elk.bundled.js'
import type { Neighbourhood } from './store.ts'
import { centerOf, route, tangle, type Box, type Line, type Route, type Size } from './route.ts'

// elkjs is CommonJS: depending on the bundler the class is the default export or the default of that.
type ElkClass = new () => { layout(graph: ElkNode): Promise<ElkNode> }
const Elk = ((ElkConstructor as unknown as { default?: ElkClass }).default ?? ElkConstructor) as ElkClass

/**
 * ELK's radial algorithm places trees, but a card can be linked to several others. So each card gets one parent
 * that decides its place, and all of its links are still drawn. A missing parent means the middle, one ring further out.
 */
export function parentsIn({ question, nodes, relationships }: Neighbourhood) {
  const linked = new Map<string, Set<string>>(nodes.map((n) => [n.id, new Set()]))
  for (const r of relationships) { linked.get(r.from)!.add(r.to); linked.get(r.to)!.add(r.from) }
  const parents = new Map<string, string | undefined>()
  const atMiddle = linked.get(question.id)!

  let ring = nodes.filter((n) => n.type === 'belief' && atMiddle.has(n.id)).map((n) => n.id)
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
type Elk = InstanceType<ElkClass>

/** Room for a link with its label between the middle and the first ring. */
const LINK = 190

async function place(elk: Elk, hood: Neighbourhood, tree: Tree, sizes: Map<string, Size>): Promise<Map<string, Box>> {
  const children: ElkNode[] = hood.nodes.map((n) => ({ id: n.id, ...sizes.get(n.id)! }))
  const edges: NonNullable<ElkNode['edges']> = []
  const connect = (from: string, to: string) => void edges.push({ id: `${from}→${to}`, sources: [from], targets: [to] })
  for (const [id, parent] of tree) {
    if (parent) { connect(parent, id); continue }
    const spacer = `spacer ${id}`
    children.push({ id: spacer, width: 1, height: 1 })
    connect(hood.question.id, spacer)
    connect(spacer, id)
  }
  const middle = sizes.get(hood.question.id)!
  const placed = await elk.layout({
    id: 'root', children, edges,
    layoutOptions: {
      'elk.algorithm': 'radial', 'elk.spacing.nodeNode': '40', 'elk.radial.centerOnRoot': 'true',
      'elk.radial.radius': String(Math.round((middle.width + middle.height) / 2 + LINK)),
    },
  })
  return new Map(placed.children!.filter((c) => sizes.has(c.id)).map((c) => [c.id, { x: c.x!, y: c.y!, width: c.width!, height: c.height! }]))
}

/** Roughly where ELK would place a tree, but fast enough to try thousands: each card gets a slice as wide as its leaves need. */
function sketch(middle: string, tree: Tree, sizes: Map<string, Size>, radii: number[]): Map<string, Box> {
  const children = new Map<string, string[]>()
  for (const [id, parent] of tree) {
    const key = parent ?? middle
    children.get(key)?.push(id) ?? children.set(key, [id])
  }
  const leaves = new Map<string, number>()
  const count = (id: string): number => {
    const n = children.get(id)?.reduce((sum, c) => sum + count(c), 0) ?? 1
    leaves.set(id, n)
    return n
  }
  const slice = (2 * Math.PI) / count(middle)
  const boxes = new Map<string, Box>()
  const put = (id: string, ring: number, from: number) => {
    const size = sizes.get(id)!, angle = (from + leaves.get(id)! / 2) * slice, r = radii[ring]
    boxes.set(id, { x: Math.cos(angle) * r - size.width / 2, y: Math.sin(angle) * r - size.height / 2, ...size })
    for (const c of children.get(id) ?? []) {
      put(c, ring + (id === middle && tree.get(c) === undefined ? 2 : 1), from)
      from += leaves.get(c)!
    }
  }
  put(middle, 0, 0)
  return boxes
}

/** Always gives the same numbers, so that the same records always look the same. */
function dice(seed: number) {
  return (below: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return Math.floor((seed / 2 ** 32) * below)
  }
}

/** `lines` are the links by id, with the size of their labels. */
export type Layout = { boxes: Map<string, Box>; routes: Map<string, Route>; lines: Map<string, Line> }

/** How many searches to run. The time for each grows with the square of the number of links, so large graphs get fewer or none. */
const startsFor = (links: number) => Math.min(10, Math.floor(1e5 / links ** 2))

/**
 * Where every card and link goes. ELK doesn't look at links outside its tree, so this tries many trees with other
 * orders and parents, lets ELK place the most promising ones, and keeps the one that is easiest to read.
 */
export async function radial(hood: Neighbourhood, sizeOf: (id: string) => Size, labelSizeOf: (id: string) => Size): Promise<Layout> {
  const sizes = new Map(hood.nodes.map((n) => [n.id, sizeOf(n.id)]))
  const lines: Line[] = hood.relationships.map(({ id, from, to }) => ({ id, from, to, label: labelSizeOf(id) }))
  const middle = hood.question.id
  const first = parentsIn(hood)
  const elk = new Elk()
  const boxes = await place(elk, hood, first, sizes)
  const byId = new Map(lines.map((l) => [l.id, l]))
  let best = { boxes, lines: byId, ...route(boxes, lines) }
  if (!tangle(boxes, lines)) return best

  const ringOf = new Map([[middle, 0]])
  for (const [id, parent] of first) ringOf.set(id, parent ? ringOf.get(parent)! + 1 : 2)
  const radii: number[] = []
  for (const [id, ring] of ringOf) {
    const [a, b] = [centerOf(boxes.get(id)!), centerOf(boxes.get(middle)!)]
    radii[ring] = Math.hypot(a.x - b.x, a.y - b.y)
  }
  const choices = new Map<string, string[]>()
  for (const [id, parent] of first) if (parent) choices.set(id, [...ringOf.keys()].filter((p) =>
    ringOf.get(p) === ringOf.get(id)! - 1 && lines.some((l) => (l.from === id && l.to === p) || (l.to === id && l.from === p))))

  const ids = [...first.keys()]
  const tries = Math.min(1500, Math.ceil(1e6 / (lines.length * (lines.length / 2 + ids.length))))
  for (let start = 1; start <= startsFor(lines.length); start++) {
    const roll = dice(start)
    let tree = first
    let cost = tangle(sketch(middle, tree, sizes, radii), lines)
    for (let i = 0; i < tries && cost; i++) {
      const id = ids[roll(ids.length)], options = choices.get(id)
      const entries = [...tree].filter(([other]) => other !== id)
      entries.splice(roll(ids.length), 0, [id, options && roll(2) ? options[roll(options.length)] : tree.get(id)])
      const next: Tree = new Map(entries)
      const found = tangle(sketch(middle, next, sizes, radii), lines)
      if (found <= cost) [tree, cost] = [next, found]
    }
    const boxes = await place(elk, hood, tree, sizes)
    const found = { boxes, lines: byId, ...route(boxes, lines) }
    if (found.cost < best.cost) best = found
  }
  return best
}
