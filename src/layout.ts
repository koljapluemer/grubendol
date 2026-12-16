// Where the cards go: the question in the middle and everything else on rings around it, placed by ELK.
import ElkConstructor, { type ElkNode } from 'elkjs/lib/elk.bundled.js'
import type { Neighbourhood } from './store.ts'

export type Size = { width: number; height: number }
export type Point = { x: number; y: number }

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

/** The top left corner of every card. */
export async function radial(hood: Neighbourhood, sizeOf: (id: string) => Size): Promise<Map<string, Point>> {
  const children: ElkNode[] = hood.nodes.map((n) => ({ id: n.id, ...sizeOf(n.id) }))
  const edges: NonNullable<ElkNode['edges']> = []
  const connect = (from: string, to: string) => void edges.push({ id: `${from}→${to}`, sources: [from], targets: [to] })
  for (const [id, parent] of parentsIn(hood)) {
    if (parent) { connect(parent, id); continue }
    const spacer = `spacer ${id}`
    children.push({ id: spacer, width: 1, height: 1 })
    connect(hood.question.id, spacer)
    connect(spacer, id)
  }
  const placed = await new Elk().layout({
    id: 'root', children, edges,
    layoutOptions: { 'elk.algorithm': 'radial', 'elk.spacing.nodeNode': '40', 'elk.radial.centerOnRoot': 'true' },
  })
  return new Map(placed.children!.map((c) => [c.id, { x: c.x!, y: c.y! }]))
}
