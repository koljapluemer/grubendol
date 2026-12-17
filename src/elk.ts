// Places the cards with ELK's radial algorithm instead of our own. It is large, so it is only loaded if VITE_LAYOUT asks for it.
import ElkConstructor, { type ElkNode } from 'elkjs/lib/elk.bundled.js'
import { firstRadius, type Place } from './layout.ts'

// elkjs is CommonJS: depending on the bundler the class is the default export or the default of that.
type ElkClass = new () => { layout(graph: ElkNode): Promise<ElkNode> }
const Elk = ((ElkConstructor as unknown as { default?: ElkClass }).default ?? ElkConstructor) as ElkClass
let elk: InstanceType<ElkClass> | undefined

export const placeWithElk: Place = async (middle, tree, sizes) => {
  const children: ElkNode[] = [...sizes].map(([id, size]) => ({ id, ...size }))
  const edges: NonNullable<ElkNode['edges']> = []
  const connect = (from: string, to: string) => void edges.push({ id: `${from}→${to}`, sources: [from], targets: [to] })
  for (const [id, parent] of tree) {
    if (parent) { connect(parent, id); continue }
    // ELK knows no empty rings, so something invisible takes the place on the first one.
    const spacer = `spacer ${id}`
    children.push({ id: spacer, width: 1, height: 1 })
    connect(middle, spacer)
    connect(spacer, id)
  }
  const placed = await (elk ??= new Elk()).layout({
    id: 'root', children, edges,
    layoutOptions: {
      'elk.algorithm': 'radial', 'elk.spacing.nodeNode': '40', 'elk.radial.centerOnRoot': 'true',
      'elk.radial.radius': String(Math.round(firstRadius(sizes.get(middle)!))),
    },
  })
  return new Map(placed.children!.filter((c) => sizes.has(c.id)).map((c) => [c.id, { x: c.x!, y: c.y!, width: c.width!, height: c.height! }]))
}
