// Layouts that place every card freely, for comparing against the columns. Dev only: see lab.ts.
// A layout gets the cards' sizes and the lines, and returns where each card goes and the path of each line.
import type { NodeType } from './model.ts'
import type { ElkNode } from 'elkjs/lib/elk-api.js'

type ElkClass = new () => { layout(graph: ElkNode): Promise<ElkNode> }

export type Box = { id: string; type: NodeType; w: number; h: number }
/** One drawn line. An assertion with several targets gives several. `line` is the assertion's id. */
export type Edge = { id: string; line: string; from: string; to: string; verb: string; kind: string }
export type Rect = { x: number; y: number; w: number; h: number }
export type Placed = { nodes: Map<string, Rect>; paths: Map<string, string>; width: number; height: number; ms: number }
export type Params = Record<string, string>
type Point = { x: number; y: number }

const MARGIN = 40
const center = (r: Rect): Point => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 })

/** Where the line from the middle of a box towards a point leaves the box. */
function border(r: Rect, toward: Point): Point {
  const c = center(r), dx = toward.x - c.x, dy = toward.y - c.y
  if (!dx && !dy) return c
  const t = Math.min(dx ? r.w / 2 / Math.abs(dx) : Infinity, dy ? r.h / 2 / Math.abs(dy) : Infinity)
  return { x: c.x + dx * Math.min(t, 1), y: c.y + dy * Math.min(t, 1) }
}
const straight = (a: Rect, b: Rect) => {
  const [p, q] = [border(a, center(b)), border(b, center(a))]
  return `M${p.x} ${p.y}L${q.x} ${q.y}`
}

/** Moves everything so the top left is at the margin, and works out the size. */
function normalise(nodes: Map<string, Rect>, paths: Map<string, string>, t0: number): Placed {
  const rs = [...nodes.values()]
  const x0 = Math.min(...rs.map((r) => r.x)) - MARGIN, y0 = Math.min(...rs.map((r) => r.y)) - MARGIN
  for (const r of rs) { r.x -= x0; r.y -= y0 }
  const shift = (d: string) => d.replace(/(-?[\d.]+(?:e-?\d+)?) (-?[\d.]+(?:e-?\d+)?)/g, (_, x, y) => `${+x - x0} ${+y - y0}`)
  for (const [k, d] of paths) paths.set(k, shift(d))
  return {
    nodes, paths, ms: Math.round(performance.now() - t0),
    width: Math.max(...rs.map((r) => r.x + r.w)) + MARGIN, height: Math.max(...rs.map((r) => r.y + r.h)) + MARGIN,
  }
}

// ---- ELK

/** Which side lines come in on, for each direction of a layered layout. */
const INCOMING = { RIGHT: 'WEST', LEFT: 'EAST', DOWN: 'NORTH', UP: 'SOUTH' } as const
/** Columns from the far end to questions. With direction LEFT this is the order of the old columns. */
const PARTITION: Record<NodeType, number> = { thing: 0, evidence: 1, belief: 2, question: 3 }

export async function elk(boxes: Box[], edges: Edge[], params: Params): Promise<Placed> {
  // elkjs is CommonJS: depending on the bundler the class is the default export or the default of that.
  const mod = (await import('elkjs/lib/elk.bundled.js')) as unknown as { default: ElkClass & { default?: ElkClass } }
  const ELK = mod.default.default ?? mod.default
  const t0 = performance.now()
  // Every param that starts with "elk." goes to ELK as it is, so any ELK option can be tried from the URL.
  const options: Params = {
    'elk.algorithm': 'layered', 'elk.direction': 'LEFT', 'elk.edgeRouting': 'ORTHOGONAL',
    'elk.spacing.nodeNode': '24', 'elk.layered.spacing.nodeNodeBetweenLayers': '160', 'elk.layered.spacing.edgeNodeBetweenLayers': '20',
    'elk.stress.desiredEdgeLength': '400', 'elk.force.repulsion': '5',
    ...Object.fromEntries(Object.entries(params).filter(([k]) => k.startsWith('elk.'))),
  }
  const layered = options['elk.algorithm'] === 'layered'
  const partition = layered && (params.partition ?? 'type') === 'type'
  if (partition) options['elk.partitioning.activate'] = 'true'
  const direction = (options['elk.direction'] as keyof typeof INCOMING) in INCOMING ? (options['elk.direction'] as keyof typeof INCOMING) : 'LEFT'

  // Ports: lines of the same kind meet the card at one point. "sides" puts against and for on opposite sides.
  const ports = layered ? (params.ports ?? 'none') : 'none'
  const portOf = (e: Edge) => (ports !== 'none' && (e.kind === 'for' || e.kind === 'against') ? `${e.to}::${e.kind}` : e.to)
  const sides = (kind: string) => {
    if (ports === 'shared') return INCOMING[direction]
    const across = direction === 'LEFT' || direction === 'RIGHT'
    return kind === 'against' ? (across ? 'NORTH' : 'WEST') : across ? 'SOUTH' : 'EAST'
  }
  const kindsInto = new Map<string, Set<string>>()
  for (const e of edges) if (portOf(e) !== e.to) (kindsInto.get(e.to) ?? kindsInto.set(e.to, new Set()).get(e.to)!).add(e.kind)

  const graph = {
    id: 'root', layoutOptions: options,
    children: boxes.map((b) => ({
      id: b.id, width: b.w, height: b.h,
      layoutOptions: {
        ...(partition ? { 'elk.partitioning.partition': String(PARTITION[b.type]) } : {}),
        ...(kindsInto.has(b.id) ? { 'elk.portConstraints': ports === 'shared' ? 'FIXED_ORDER' : 'FIXED_SIDE' } : {}),
      },
      ports: ['against', 'for'].filter((k) => kindsInto.get(b.id)?.has(k)).map((k, i) => ({
        id: `${b.id}::${k}`, width: 1, height: 1,
        layoutOptions: { 'elk.port.side': sides(k), 'elk.port.index': String(direction === 'RIGHT' || direction === 'UP' ? 1 - i : i) },
      })),
    })),
    edges: edges.map((e) => ({ id: e.id, sources: [e.from], targets: [portOf(e)] })),
  }
  const out = await new ELK().layout(graph)

  const nodes = new Map(out.children!.map((c) => [c.id, { x: c.x!, y: c.y!, w: c.width!, h: c.height! }]))
  const paths = new Map<string, string>()
  const splines = layered && options['elk.edgeRouting'] === 'SPLINES'
  for (const e of out.edges ?? []) {
    const s = e.sections?.[0]
    const edge = edges.find((x) => x.id === e.id)!
    // Only the layered algorithm routes lines. For the others, draw them straight from border to border.
    if (!s || !layered) { paths.set(e.id, straight(nodes.get(edge.from)!, nodes.get(edge.to)!)); continue }
    const pts = [s.startPoint, ...(s.bendPoints ?? []), s.endPoint]
    // With splines, the bend points are the control points of cubic Bézier pieces.
    paths.set(e.id, splines && pts.length > 2 && pts.length % 3 === 1
      ? `M${pts[0].x} ${pts[0].y}` + pts.slice(1).map((p, i) => `${i % 3 ? '' : 'C'}${p.x} ${p.y} `).join('')
      : `M${pts.map((p) => `${p.x} ${p.y}`).join('L')}`)
  }
  return normalise(nodes, paths, t0)
}

// ---- Radial

/**
 * Questions in the middle, beliefs on a ring around them grouped by question, evidence on a ring outside that,
 * each piece placed towards the beliefs it is about, and things outside it all.
 */
export function radial(boxes: Box[], edges: Edge[], params: Params): Placed {
  const t0 = performance.now()
  const gap = Number(params['radial.gap'] ?? 120)
  const tension = Number(params['radial.tension'] ?? 0.85)
  const spread = params['radial.spread'] ?? 'links'
  const byId = new Map(boxes.map((b) => [b.id, b]))
  const ofType = (t: NodeType) => boxes.filter((b) => b.type === t)
  const angle = new Map<string, number>()
  const radius = new Map<string, number>()
  const TAU = Math.PI * 2

  // Which questions are in the middle: the one every other question is part of, or the only one.
  const questions = ofType('question')
  const partOf = (id: string) => edges.find((e) => e.from === id && e.verb === 'part of')?.to
  const roots = questions.filter((q) => !partOf(q.id))
  const middle = roots.length === 1 ? roots[0] : undefined

  // Sectors: one per question on the ring, sized by how many beliefs answer it. Beliefs of the middle question get their own.
  const answers = (b: string) => edges.find((e) => e.from === b && e.verb === 'answers')?.to
  const groups = [...(middle ? [middle] : []), ...questions.filter((q) => q !== middle)].map((q) => ({ q, beliefs: ofType('belief').filter((b) => answers(b.id) === q.id) }))
  const loose = ofType('belief').filter((b) => !groups.some((g) => g.beliefs.includes(b)))
  if (loose.length) groups.push({ q: undefined as unknown as Box, beliefs: loose })
  const total = groups.reduce((s, g) => s + g.beliefs.length + (g.q && g.q !== middle ? 1 : 0), 0) || 1
  let at = -Math.PI / 2
  for (const g of groups) {
    const size = ((g.beliefs.length + (g.q && g.q !== middle ? 1 : 0)) / total) * TAU
    if (g.q && g.q !== middle) angle.set(g.q.id, at + size / 2)
    g.beliefs.forEach((b, i) => angle.set(b.id, at + ((i + 0.5) / g.beliefs.length) * size))
    at += size
  }
  // An empty sector still needs an angle for its question.
  for (const q of questions) if (q !== middle && !angle.has(q.id)) angle.set(q.id, 0)

  /** The circular mean of the angles of what a card is linked to. Lines that speak against count more, as in the columns. */
  const target = (id: string) => {
    let x = 0, y = 0
    for (const e of edges) {
      const other = e.from === id ? e.to : e.to === id ? e.from : undefined
      const a = other === undefined ? undefined : angle.get(other)
      if (a === undefined || other === middle?.id) continue
      const w = e.verb === 'surprising if' ? 3 : e.verb === 'about' ? 0.1 : 1
      x += Math.cos(a) * w; y += Math.sin(a) * w
    }
    return x || y ? Math.atan2(y, x) : undefined
  }
  /** How much of the circle and of the radius a card takes at an angle. */
  const along = (b: Box, a: number) => Math.abs(b.w * Math.sin(a)) + Math.abs(b.h * Math.cos(a))
  const across = (b: Box, a: number) => Math.abs(b.w * Math.cos(a)) + Math.abs(b.h * Math.sin(a))

  // Rings from the inside out. Each ring is as large as it must be to fit its cards and clear the ring inside it.
  const rings: Box[][] = [questions.filter((q) => q !== middle), ofType('belief'), ofType('evidence'), ofType('thing')].filter((r) => r.length)
  let inner = middle ? Math.max(middle.w, middle.h) / 2 : 0
  for (const ring of rings) {
    const wanted = new Map(ring.map((b) => [b.id, angle.get(b.id) ?? target(b.id)]))
    // Cards linked to nothing placed yet go evenly into the gaps.
    ring.forEach((b, i) => wanted.get(b.id) === undefined && wanted.set(b.id, (i / ring.length) * TAU))
    const half = Math.max(...ring.map((b) => across(b, wanted.get(b.id)!) / 2))
    const room = ring.reduce((s, b) => s + along(b, wanted.get(b.id)!) + 24, 0)
    const r = Math.max(inner + gap + half, room / TAU / 0.9)
    const sorted = [...ring].sort((a, b) => wanted.get(a.id)! - wanted.get(b.id)!)
    const theta = sorted.map((b) => wanted.get(b.id)!)
    const need = sorted.map((b) => (along(b, theta[sorted.indexOf(b)]) + 24) / r)
    if (spread === 'even' || ring.length === 1) {
      // Even spacing, turned to sit as close as possible to where each card wants to be.
      const step = TAU / ring.length
      const turn = Math.atan2(...theta.reduce(([y, x], t, i) => [y + Math.sin(t - i * step), x + Math.cos(t - i * step)], [0, 0]) as [number, number])
      theta.forEach((_, i) => (theta[i] = turn + i * step))
    } else {
      // Push neighbours apart until they don't overlap, keeping each as close to its wish as that allows.
      for (let round = 0; round < 400; round++) {
        let moved = false
        for (let i = 0; i < theta.length; i++) {
          const j = (i + 1) % theta.length
          const between = j ? theta[j] - theta[i] : theta[0] + TAU - theta[i]
          const short = (need[i] + need[j]) / 2 - between
          if (short > 1e-4) { theta[i] -= short / 2; theta[j] += short / 2; moved = true }
        }
        if (!moved) break
      }
    }
    sorted.forEach((b, i) => { angle.set(b.id, theta[i]); radius.set(b.id, r) })
    inner = r + Math.max(...sorted.map((b) => across(b, angle.get(b.id)!) / 2))
  }

  const nodes = new Map<string, Rect>()
  if (middle) { nodes.set(middle.id, { x: -middle.w / 2, y: -middle.h / 2, w: middle.w, h: middle.h }); radius.set(middle.id, 0) }
  for (const [id, a] of angle) {
    const b = byId.get(id)!, r = radius.get(id)!
    nodes.set(id, { x: Math.cos(a) * r - b.w / 2, y: Math.sin(a) * r - b.h / 2, w: b.w, h: b.h })
  }

  // Lines between rings run through the gap between them, along a circle, so lines to one card come together before
  // they reach it. Tension 0 draws them straight. Lines within a ring bow towards the middle.
  const paths = new Map<string, string>()
  const O = { x: 0, y: 0 }
  const on = (a: number, r: number) => ({ x: Math.cos(a) * r, y: Math.sin(a) * r })
  const mix = (p: Point, q: Point, t: number) => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t })
  for (const e of edges) {
    const [A, B] = [nodes.get(e.from)!, nodes.get(e.to)!]
    if (params['radial.edges'] === 'straight') { paths.set(e.id, straight(A, B)); continue }
    const [ra, rb] = [radius.get(e.from)!, radius.get(e.to)!]
    if (Math.abs(ra - rb) < 1) {
      const [p, q] = [border(A, O), border(B, O)]
      const c = mix(mix(p, q, 0.5), O, 0.5 * tension)
      paths.set(e.id, `M${p.x} ${p.y}Q${c.x} ${c.y} ${q.x} ${q.y}`)
      continue
    }
    const [outer, innerR] = ra > rb ? [e.from, e.to] : [e.to, e.from]
    const [ro, ri] = [nodes.get(outer)!, nodes.get(innerR)!]
    const [ao, ai] = [angle.get(outer)!, angle.get(innerR) ?? angle.get(outer)!]
    const bus = (Math.hypot(center(ri).x, center(ri).y) + Math.hypot(center(ro).x, center(ro).y)) / 2
    const c1 = on(ao, bus), c2 = radius.get(innerR) ? on(ai, bus) : mix(O, c1, 0.4)
    const p = border(ro, O), q = border(ri, c2)
    const [s1, s2] = [mix(p, q, 1 / 3), mix(p, q, 2 / 3)]
    const [k1, k2] = [mix(s1, c1, tension), mix(s2, c2, tension)]
    const d = `M${p.x} ${p.y}C${k1.x} ${k1.y} ${k2.x} ${k2.y} ${q.x} ${q.y}`
    // Keep the drawing direction from the line's start, so a path's midpoint and its ends mean the same everywhere.
    paths.set(e.id, outer === e.from ? d : `M${q.x} ${q.y}C${k2.x} ${k2.y} ${k1.x} ${k1.y} ${p.x} ${p.y}`)
  }
  return normalise(nodes, paths, t0)
}
