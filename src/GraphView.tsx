// Draws one question's neighbourhood. React Flow does the drawing, zooming and panning, layout.ts says where cards go,
// and unfold.ts where those go that are added by unfolding a card.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Controls, MarkerType, ReactFlow, useNodesInitialized, useNodesState, useOnViewportChange, useReactFlow, type Viewport } from '@xyflow/react'
import type { Card as Record, Relationship } from './model.ts'
import type { Neighbourhood, Store, Surroundings } from './store.ts'
import { Card, GraphContext, Link, type CardNode, type LinkEdge } from './Card.tsx'
import { placeOnRings, radial, type Layout } from './layout.ts'
import { boxAround, centerOf, shorten, type Box } from './route.ts'
import { extend, controlScale, stubSides, without, type Side } from './unfold.ts'
import { useTint } from './tint.ts'

/** What the pointer rests on, a moment late. A pointer that only passes over a card, or through the gap between two,
 *  then doesn't light up and dim the whole graph each time. */
function useHovered(): [string | undefined, (id?: string) => void] {
  const [hovered, setHovered] = useState<string>()
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const hover = useCallback((id?: string) => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setHovered(id), id ? 60 : 150)
  }, [])
  useEffect(() => () => clearTimeout(timer.current), [])
  return [hovered, hover]
}

/** Below this zoom, text is too small to read, so opening a card zooms in. */
const READABLE = 0.7
const MARGIN = 32

/** Moves the view no more than it takes to show something. */
function useReveal(view: React.RefObject<HTMLDivElement | null>) {
  const { getViewport, setViewport } = useReactFlow()
  /** Where the view was before it zoomed in on something, and where it went. */
  const trip = useRef<{ before: Viewport; after: Viewport }>(undefined)
  const go = useCallback((to: Viewport) => void setViewport(to, { duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 300 }), [setViewport])

  const reveal = useCallback((boxes: Box[], toRead: boolean) => {
    const { offsetWidth: width, offsetHeight: height } = view.current!
    const now = getViewport()
    const [left, top] = [Math.min(...boxes.map((b) => b.x)), Math.min(...boxes.map((b) => b.y))]
    const [right, bottom] = [Math.max(...boxes.map((b) => b.x + b.width)), Math.max(...boxes.map((b) => b.y + b.height))]
    const fits = Math.min((width - 2 * MARGIN) / (right - left), (height - 2 * MARGIN) / (bottom - top))
    const zoom = toRead ? (now.zoom < READABLE ? 1 : now.zoom) : Math.min(now.zoom, fits)
    let to: Viewport
    if (zoom !== now.zoom) to = { zoom, x: width / 2 - ((left + right) / 2) * zoom, y: height / 2 - ((top + bottom) / 2) * zoom }
    else {
      // The start of something too large matters more than its end.
      const shift = (from: number, until: number, room: number) => Math.max(Math.min(0, room - MARGIN - until), MARGIN - from)
      to = {
        zoom, x: now.x + shift(left * zoom + now.x, right * zoom + now.x, width), y: now.y + shift(top * zoom + now.y, bottom * zoom + now.y, height),
      }
    }
    if (to.x === now.x && to.y === now.y && to.zoom === now.zoom) return
    if (toRead && zoom !== now.zoom) trip.current = { before: now, after: to }
    go(to)
  }, [view, getViewport, go])

  /** Goes back to where the view was, unless it has been moved since. */
  const back = useCallback(() => {
    const now = getViewport(), made = trip.current
    trip.current = undefined
    if (made && Math.abs(now.x - made.after.x) < 1 && Math.abs(now.y - made.after.y) < 1 && Math.abs(now.zoom - made.after.zoom) < 0.001) go(made.before)
  }, [getViewport, go])
  return { reveal, back }
}

/** `VITE_LAYOUT=elk` places cards with ELK instead, to compare on graphs that our own placement handles badly. */
const placement = async () => import.meta.env.VITE_LAYOUT === 'elk' ? (await import('./elk.ts')).placeWithElk : placeOnRings

const nodeTypes = { card: Card }
const edgeTypes = { link: Link }
/** A card can be linked to hundreds of others, so they show a few at a time. */
const AT_ONCE = 8

const merged = <T,>(a: Map<string, T>, b: Map<string, T>) => new Map([...a, ...b])
const cardNode = (record: Record, middle = false): CardNode =>
  ({ id: record.id, type: 'card', position: { x: 0, y: 0 }, data: { record, middle, assertions: [], open: false } })

export function GraphView({ store, hood, onMove }: { store: Store; hood: Neighbourhood; onMove: (questionId: string) => void }) {
  const middle = hood.question.id
  const [nodes, setNodes, onNodesChange] = useNodesState<CardNode>(hood.nodes.map((n) => cardNode(n, n.id === middle)))
  /** Everything loaded so far. Its links also lead to cards that aren't shown. */
  const [known, setKnown] = useState<Surroundings>(() => ({ ...hood, relationships: [...hood.relationships, ...hood.beyond] }))
  /** The cards that were unfolded, and which card each was unfolded from. Those unfolded first come first. */
  const [visitors, setVisitors] = useState(new Map<string, string>())
  const [layout, setLayout] = useState<Layout>()
  const [sides, setSides] = useState(new Map<string, Side>())
  const [open, setOpen] = useState(new Set<string>())
  const view = useRef<HTMLDivElement>(null)
  const [hovered, hover] = useHovered()
  const [shown, setShown] = useState(false)
  const { getInternalNode, fitView } = useReactFlow()
  const { reveal, back } = useReveal(view)

  // Set directly, because drawing everything again on each step of a zoom would be slow.
  useOnViewportChange({ onChange: useCallback(({ zoom }: Viewport) => view.current?.style.setProperty('--control-scale', String(controlScale(zoom))), []) })

  const on = useMemo(() => new Map([...hood.nodes, ...known.nodes.filter((n) => visitors.has(n.id))].map((n) => [n.id, n])), [hood, known, visitors])
  const links = useMemo(() => known.relationships.filter((r) => on.has(r.from) && on.has(r.to)), [known, on])
  /** The linked cards that aren't shown, for each card that has any. */
  const beyond = useMemo(() => {
    const found = new Map<string, Set<string>>()
    for (const { from, to } of known.relationships) for (const [here, there] of [[from, to], [to, from]]) {
      if (on.has(here) && !on.has(there)) found.set(here, (found.get(here) ?? new Set()).add(there))
    }
    return found
  }, [known, on])

  const labelSize = (id: string) => {
    const badge = view.current!.querySelector<HTMLElement>(`[data-link="${id}"]`)
    return { width: badge?.offsetWidth ?? 0, height: badge?.offsetHeight ?? 0 }
  }
  const nodeSize = (id: string) => {
    const { width = 0, height = 0 } = getInternalNode(id)?.measured ?? {}
    return { width, height }
  }

  // Cards and labels are as large as their text, so they are drawn invisibly first and placed once their sizes are known.
  const measured = useNodesInitialized()
  useEffect(() => {
    if (!measured) return
    let current = true
    placement().then((place) => radial(hood, nodeSize, labelSize, place)).then((l) => {
      if (!current) return
      setSides(stubSides(l, [...new Set(hood.beyond.flatMap((r) => [r.from, r.to]))].filter((id) => l.boxes.has(id)), centerOf(l.boxes.get(middle)!)))
      setLayout((now) => now ?? l)
    }, (e) => console.error('Layout failed', e))
    return () => { current = false }
    // Only the first measurement counts: what is unfolded later is placed around what is there.
  }, [measured || !!layout, hood])
  // The graph stays hidden until the view fits it, so that it doesn't first show for a moment at the wrong place and size.
  const ready = !!layout
  useEffect(() => {
    if (!ready) return
    let current = true
    const frame = requestAnimationFrame(() => void fitView({ padding: '32px' }).then(() => { if (current) setShown(true) }))
    return () => { current = false; cancelAnimationFrame(frame) }
  }, [ready, fitView])

  // Unfolded cards are measured in the same way, and then find a place.
  useEffect(() => {
    if (!layout) return
    const added = [...visitors].filter(([id]) => !layout.boxes.has(id)).map(([id, from]) => ({ id, from, size: nodeSize(id), stub: beyond.has(id) }))
    if (!added.length || added.some((a) => !a.size.height)) return
    const lines = links.filter((r) => !layout.lines.has(r.id)).map(({ id, from, to }) => ({ id, from, to, label: labelSize(id) }))
    const grown = new Map([...open].filter((id) => layout.boxes.has(id)).map((id) => [id, { ...layout.boxes.get(id)!, ...nodeSize(id) }]))
    const next = extend(layout, added, lines, sides, grown, centerOf(layout.boxes.get(middle)!))
    setLayout(next.layout)
    setSides(next.sides)
    reveal([...new Set(added.flatMap((a) => [a.id, a.from]))].map((id) => next.layout.boxes.get(id)!), false)
  }, [nodes, visitors, layout])

  const unfold = async (id: string) => {
    const ids = [...beyond.get(id) ?? []].slice(0, AT_ONCE)
    const found = await store.cards(ids)
    setKnown((k) => ({
      nodes: [...new Map([...k.nodes, ...found.nodes].map((n) => [n.id, n])).values()],
      relationships: [...new Map([...k.relationships, ...found.relationships].map((r) => [r.id, r])).values()],
      assertions: merged(k.assertions, found.assertions), verdicts: merged(k.verdicts, found.verdicts),
      contributions: merged(k.contributions, found.contributions),
    }))
    // Whichever stub showed a card first keeps it, should two be clicked at once.
    setVisitors((v) => new Map([...v, ...found.nodes.filter((n) => !v.has(n.id)).map((n): [string, string] => [n.id, id])]))
    setNodes((all) => [...all, ...found.nodes.filter((n) => !all.some((a) => a.id === n.id)).map((n) => cardNode(n))])
  }
  /** Also folds whatever was unfolded from the cards that go. */
  const fold = (id: string) => {
    const gone = new Set<string>()
    for (const [visitor, from] of visitors) if (from === id || gone.has(from)) gone.add(visitor)
    setVisitors(new Map([...visitors].filter(([v]) => !gone.has(v))))
    setNodes((all) => all.filter((n) => !gone.has(n.id)))
    setLayout((l) => l && without(l, gone))
    setSides(new Map([...sides].filter(([s]) => !gone.has(s))))
    setOpen(new Set([...open].filter((o) => !gone.has(o))))
    hover()
  }

  const toggle = (id: string) => {
    const next = new Set(open)
    if (!next.delete(id)) next.add(id)
    setOpen(next)
    if (!next.size) back()
    // Its full size is only known once it is drawn.
    else if (next.has(id)) requestAnimationFrame(() => {
      const box = layout?.boxes.get(id), label = layout?.routes.get(id)?.label
      const card = view.current?.querySelector<HTMLElement>(`.react-flow__node[data-id="${id}"]`)
      if (box && card) reveal([{ ...box, height: card.offsetHeight }], true)
      else if (label) reveal([boxAround(label, labelSize(id))], true)
    })
  }
  const closeAll = useCallback(() => {
    if (open.size) { setOpen(new Set()); back() }
  }, [open, back])
  useEffect(() => {
    const close = (e: KeyboardEvent) => { if (e.key === 'Escape') closeAll() }
    addEventListener('keydown', close)
    return () => removeEventListener('keydown', close)
  }, [closeAll])

  // Whatever is hovered stands out together with what it is linked to.
  const near = useMemo(() => {
    const found = new Set<string>()
    for (const r of links) if ([r.id, r.from, r.to].includes(hovered!)) for (const id of [r.id, r.from, r.to]) found.add(id)
    if (hovered && on.has(hovered)) found.add(hovered)
    return found
  }, [links, on, hovered])
  const look = (id: string) => (near.size ? (near.has(id) ? 'near' : 'far') : '')

  // A belief's link to the question in the middle stands out, and links to other questions step back.
  const weight = ({ from, to }: Relationship) => {
    const others = [from, to].filter((id) => id !== middle).map((id) => on.get(id)!.type)
    if (others.includes('question')) return 'aside'
    return others.length === 1 && others[0] === 'belief' ? 'main' : ''
  }

  const unfolded = new Set(visitors.values())
  const cards = nodes.map((n): CardNode => {
    const box = layout?.boxes.get(n.id), side = sides.get(n.id), isOpen = open.has(n.id)
    return {
      ...n, position: box ?? n.position, zIndex: isOpen ? 1000 : 0,
      className: `${look(n.id)} ${visitors.has(n.id) ? 'visitor' : ''} ${box || !layout ? '' : 'measuring'}`,
      data: {
        ...n.data, assertions: known.assertions.get(n.id) ?? [], open: isOpen, height: box?.height,
        stub: side && { side, more: beyond.get(n.id)?.size ?? 0, unfolded: unfolded.has(n.id) },
      },
    }
  })
  const boxOf = (id: string) => ({ ...layout!.boxes.get(id)!, ...(open.has(id) ? nodeSize(id) : {}) })
  const tint = useTint()
  const edges = links.map((r): LinkEdge => {
    const route = layout?.routes.get(r.id), color = tint('label', r.label)
    return {
      id: r.id, type: 'link', source: r.from, target: r.to, label: r.label, className: `${look(r.id)} ${weight(r)}`, focusable: false,
      data: {
        record: r, assertions: known.assertions.get(r.id) ?? [], open: open.has(r.id), tint: color, look: `${look(r.id)} ${weight(r)}`,
        route: route && shorten(route, boxOf(r.from), boxOf(r.to)),
      },
      markerEnd: { type: MarkerType.ArrowClosed, width: 18, height: 18, color },
    }
  })
  return <GraphContext.Provider value={{ hover, toggle, unfold, fold, verdicts: known.verdicts, contributions: known.contributions }}><ReactFlow<CardNode, LinkEdge>
    ref={view} className={shown ? '' : 'measuring'} inert={!shown} nodes={cards} edges={edges}
    nodeTypes={nodeTypes} edgeTypes={edgeTypes} onNodesChange={onNodesChange}
    onNodeClick={(_, n) => { if (n.data.record.type === 'question' && n.id !== middle) onMove(n.id) }}
    onPaneClick={closeAll}
    onNodeMouseEnter={(_, n) => hover(n.id)} onNodeMouseLeave={() => hover()}
    onEdgeMouseEnter={(_, e) => hover(e.id)} onEdgeMouseLeave={() => hover()}
    nodesDraggable={false} nodesConnectable={false} nodesFocusable={false} elementsSelectable={false}
    minZoom={0.02} maxZoom={2}>
    <Controls showInteractive={false} />
  </ReactFlow></GraphContext.Provider>
}
