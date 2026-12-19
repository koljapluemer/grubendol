// Draws one question's neighbourhood. React Flow does the drawing, zooming and panning, view.ts says what is shown,
// layout.ts where cards go, and unfold.ts where those go that are added by unfolding a card.
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Controls, MarkerType, ReactFlow, useNodesInitialized, useOnViewportChange, useReactFlow, type OnNodesChange, type Viewport } from '@xyflow/react'
import type { Joint, Neighbourhood, Store } from './store.ts'
import { Card, GraphContext, Link, type CardNode, type LinkEdge } from './Card.tsx'
import { radial } from './layout.ts'
import { boxAround, centerOf, type Box, type Size } from './geometry.ts'
import { halves, shorten } from './route.ts'
import { isLine, legsOf, lineOf, withHubs } from './hub.ts'
import { Hyperedges, type Leg, type Plate } from './Hyperedges.tsx'
import { controlScale } from './stub.ts'
import { extend } from './unfold.ts'
import { closeAll, contentsOf, fold, measure, nextFrom, toggle, unfold, viewOf } from './view.ts'
import { Phrases, useTint } from './tint.ts'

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
/** A small picture of the page shows the middle of a large graph, rather than all of it too small to make out. */
const PICTURED = 0.6

/** Moves the view no more than it takes to show something. */
function useReveal(pane: React.RefObject<HTMLDivElement | null>) {
  const { getViewport, setViewport } = useReactFlow()
  /** Where the view was before it zoomed in on something, and where it went. */
  const trip = useRef<{ before: Viewport; after: Viewport }>(undefined)
  const go = useCallback((to: Viewport) => void setViewport(to, { duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 300 }), [setViewport])

  const reveal = useCallback((boxes: Box[], toRead: boolean) => {
    const { offsetWidth: width, offsetHeight: height } = pane.current!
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
  }, [pane, getViewport, go])

  /** Goes back to where the view was, unless it has been moved since. */
  const back = useCallback(() => {
    const now = getViewport(), made = trip.current
    trip.current = undefined
    if (made && Math.abs(now.x - made.after.x) < 1 && Math.abs(now.y - made.after.y) < 1 && Math.abs(now.zoom - made.after.zoom) < 0.001) go(made.before)
  }, [getViewport, go])
  return { reveal, back }
}

/** How much faster than the ground each layer moves, as if seen from above. */
const LIFT = 0.06
/** How far the shadow of each layer falls to the right and down, at full size. Zoomed out it shrinks less than the cards do, or it couldn't be seen. */
const SHADOW = { x: 12, y: 20 }

/** Shows what floats above the cards in perspective, so that it moves against the ground as the view moves. */
function useParallax(pane: React.RefObject<HTMLDivElement | null>) {
  return useCallback(({ x, y, zoom }: Viewport) => {
    const { current: element } = pane
    if (!element) return
    const set = (name: string, to: number) => element.style.setProperty(name, to.toFixed(2))
    set('--sx', SHADOW.x / Math.sqrt(zoom))
    set('--sy', SHADOW.y / Math.sqrt(zoom))
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    // Whatever is in the middle of the page is seen from straight above, and the rest leans away from there.
    element.style.setProperty('--lift', String(LIFT))
    set('--px', ((x - element.offsetWidth / 2) / zoom) * LIFT)
    set('--py', ((y - element.offsetHeight / 2) / zoom) * LIFT)
  }, [pane])
}

const nodeTypes = { card: Card }
const edgeTypes = { link: Link }
/** A card can be linked to hundreds of others, so they show a few at a time. */
const AT_ONCE = 8

export function GraphView({ store, hood, onMove }: { store: Store; hood: Neighbourhood; onMove: (questionId: string) => void }) {
  const middle = hood.question.id
  const [view, setView] = useState(() => viewOf(hood))
  const { known, visitors, sizes, layout, open } = view
  const { cards, joints, beyond } = useMemo(() => contentsOf({ hood, known, visitors }), [hood, known, visitors])
  const pane = useRef<HTMLDivElement>(null)
  const [hovered, hover] = useHovered()
  const [shown, setShown] = useState(false)
  const { fitView, getZoom, setCenter } = useReactFlow()
  const { reveal, back } = useReveal(pane)

  // Set directly, because drawing everything again on each step of a zoom would be slow.
  const shift = useParallax(pane)
  useOnViewportChange({ onChange: useCallback((to: Viewport) => {
    pane.current?.style.setProperty('--control-scale', String(controlScale(to.zoom)))
    shift(to)
  }, [shift]) })

  const labelSize = (id: string) => {
    const badge = pane.current!.querySelector<HTMLElement>(`[data-link="${id}"]`)
    return { width: badge?.offsetWidth ?? 0, height: badge?.offsetHeight ?? 0 }
  }
  const sizeOf = (id: string) => sizes.get(id) ?? { width: 0, height: 0 }
  // Cards can't be moved, selected or removed by hand, so their size is all that React Flow has to say about them.
  const onNodesChange = useCallback<OnNodesChange<CardNode>>((changes) => {
    const found = new Map(changes.getByType('dimensions').flatMap((c): [string, Size][] => (c.dimensions ? [[c.id, c.dimensions]] : [])))
    if (found.size) setView((v) => measure(v, found))
  }, [])

  // Cards and labels are as large as their text, so they are drawn invisibly first and placed once their sizes are known.
  const drawn = useNodesInitialized()
  const measured = drawn && hood.nodes.every((n) => sizes.has(n.id))
  useEffect(() => {
    if (!measured) return
    setView((v) => (v.layout ? v : { ...v, layout: radial(hood, sizeOf, labelSize) }))
    // Only the first measurement counts: what is unfolded later is placed around what is there.
  }, [measured || !!layout, hood])
  // The graph stays hidden until the view fits it, so that it doesn't first show for a moment at the wrong place and size.
  const ready = !!layout
  useEffect(() => {
    if (!ready) return
    let current = true
    const frame = requestAnimationFrame(() => void (async () => {
      await fitView({ padding: '32px' })
      const { x, y } = centerOf(layout.boxes.get(middle)!)
      if (document.documentElement.classList.contains('preview') && getZoom() < PICTURED) await setCenter(x, y, { zoom: PICTURED })
      if (current) setShown(true)
    })())
    return () => { current = false; cancelAnimationFrame(frame) }
  }, [ready, fitView, getZoom, setCenter])

  // Unfolded cards are measured in the same way, and then find a place.
  useEffect(() => {
    if (!layout) return
    const added = [...visitors].filter(([id]) => !layout.boxes.has(id)).map(([id, from]) => ({ id, from, size: sizeOf(id), stub: beyond.has(id) }))
    if (!added.length || added.some((a) => !a.size.height)) return
    const fresh = joints.filter((j) => (isLine(j) ? !layout.lines.has(j.id) : !layout.boxes.has(j.id)))
    const lines = fresh.filter(isLine).map((j) => lineOf(j, labelSize(j.id)))
    const grown = new Map([...open].filter((id) => cards.has(id) && layout.boxes.has(id)).map((id) => [id, { ...layout.boxes.get(id)!, ...sizeOf(id) }]))
    const next = withHubs(extend(layout, added, lines, grown), fresh.filter((j) => !isLine(j)), labelSize, grown)
    setView((v) => (v.layout === layout ? { ...v, layout: next } : v))
    reveal([...new Set(added.flatMap((a) => [a.id, a.from]))].map((id) => next.boxes.get(id)!), false)
  }, [sizes, visitors, layout])

  /** The middle of a link's label or a hyperedge's plate. */
  const plateAt = (id: string) => (cards.has(id) ? undefined : layout?.routes.get(id)?.label ?? (layout?.boxes.has(id) ? centerOf(layout.boxes.get(id)!) : undefined))
  const onUnfold = async (id: string) => {
    const found = await store.cards(nextFrom(view, id, AT_ONCE))
    setView((v) => unfold(v, id, found))
  }
  const onFold = (id: string) => { setView((v) => fold(v, id)); hover() }
  const onToggle = (id: string) => {
    const next = toggle(view, id)
    setView((v) => toggle(v, id))
    if (!next.open.size) back()
    // Its full size is only known once it is drawn.
    else if (next.open.has(id)) requestAnimationFrame(() => {
      const box = layout?.boxes.get(id), label = plateAt(id)
      const card = pane.current?.querySelector<HTMLElement>(`.react-flow__node[data-id="${id}"]`)
      if (box && card) reveal([{ ...box, height: card.offsetHeight }], true)
      else if (label) reveal([boxAround(label, labelSize(id))], true)
    })
  }
  const onCloseAll = useCallback(() => {
    if (open.size) { setView(closeAll); back() }
  }, [open, back])
  useEffect(() => {
    const close = (e: KeyboardEvent) => { if (e.key === 'Escape') onCloseAll() }
    addEventListener('keydown', close)
    return () => removeEventListener('keydown', close)
  }, [onCloseAll])

  // Whatever is hovered stands out together with what it is linked to.
  const near = useMemo(() => {
    const found = new Set<string>()
    if (hovered) for (const j of joints) if ([j.id, j.onto, ...(j.onto ? j.from : j.cards)].includes(hovered)) for (const id of [j.id, j.onto, ...(j.onto ? j.from : j.cards)]) if (id) found.add(id)
    if (hovered && cards.has(hovered)) found.add(hovered)
    return found
  }, [joints, cards, hovered])
  const look = (id: string) => (near.size ? (near.has(id) ? 'near' : 'far') : '')

  // An answer's link to the question in the middle stands out, and links to other questions step back.
  const weight = (j: Joint) => {
    const others = j.cards.filter((id) => id !== middle).map((id) => cards.get(id)!.type)
    if (others.includes('question')) return 'aside'
    return others.length === 1 && j.record.type === 'hyperedge' ? 'main' : ''
  }

  const unfolded = new Set(visitors.values())
  const nodes = [...cards.values()].map((record): CardNode => {
    const { id } = record, box = layout?.boxes.get(id), side = layout?.sides.get(id), isOpen = open.has(id)
    return {
      id, type: 'card', position: box ?? { x: 0, y: 0 }, measured: sizes.get(id), zIndex: isOpen ? 1000 : 0,
      className: `${look(id)} ${visitors.has(id) ? 'visitor' : ''} ${box || !layout ? '' : 'measuring'}`,
      data: {
        record, middle: id === middle, open: isOpen, height: box?.height,
        stub: side && { side, more: beyond.get(id)?.size ?? 0, unfolded: unfolded.has(id) },
      },
    }
  })
  const boxOf = (id: string) => ({ ...layout!.boxes.get(id)!, ...(open.has(id) ? sizeOf(id) : {}) })
  const tint = useTint(), { t, i18n: { language: lang } } = useTranslation(), phrases = useContext(Phrases)
  const lookOf = (j: Joint) => `${look(j.id)} ${weight(j)}`
  const routeOf = (id: string, from: Box, to: Box) => { const route = layout?.routes.get(id); return route && shorten(route, from, to) }
  // Links and answers lie on the ground with the cards, and all other hyperedges float above.
  const edges = joints.filter((j) => j.layer === 0).map((j): LinkEdge => {
    const { id, from: [from], to: [to], record } = j, label = record.type === 'link' ? phrases.get(record.label)?.in?.[lang] ?? record.label : t('kinds.answers')
    const color = record.type === 'link' ? tint(record.label) : undefined, className = lookOf(j)
    return {
      id, type: 'link', source: from, target: to, label, ariaLabel: label, className, focusable: false,
      data: { joint: j, open: open.has(id), tint: color, look: className, route: layout && routeOf(id, boxOf(from), boxOf(to)) },
      markerEnd: { type: MarkerType.ArrowClosed, width: 18, height: 18, color },
    }
  })
  const layers = new Map(joints.map((j) => [j.id, j.layer]))
  const plates = joints.filter((j) => j.layer > 0).map((j): Plate => {
    const at = plateAt(j.id), state = { joint: j, at, size: layout?.lines.get(j.id)?.label ?? layout?.boxes.get(j.id) ?? { width: 0, height: 0 }, look: lookOf(j), open: open.has(j.id) }
    if (!layout || !at) return { ...state, legs: [] }
    if (isLine(j)) {
      const { from, to } = lineOf(j, { width: 0, height: 0 }), route = routeOf(j.id, boxOf(from), boxOf(to))!
      return { ...state, legs: halves(route).map((half, i) => ({ ...half, arrow: i === 1 && j.to.length > 0, foot: 0 })) }
    }
    return { ...state, legs: legsOf(j).flatMap(({ id, member }): Leg[] => {
      const route = routeOf(id, cards.has(member) ? boxOf(member) : layout.boxes.get(member)!, layout.boxes.get(j.id)!)
      return route ? [{ card: route.start, control: route.control, plate: route.end, arrow: !j.from.includes(member), foot: layers.get(member) ?? 0 }] : []
    }) }
  })
  const ariaLabels = {
    'controls.ariaLabel': t('controls.label'), 'controls.zoomIn.ariaLabel': t('controls.zoomIn'),
    'controls.zoomOut.ariaLabel': t('controls.zoomOut'), 'controls.fitView.ariaLabel': t('controls.fit'),
  }
  return <GraphContext.Provider value={{ known, hover, toggle: onToggle, unfold: onUnfold, fold: onFold }}><ReactFlow<CardNode, LinkEdge>
    ref={pane} className={shown ? '' : 'measuring'} inert={!shown} nodes={nodes} edges={edges}
    nodeTypes={nodeTypes} edgeTypes={edgeTypes} onNodesChange={onNodesChange}
    onNodeClick={(_, n) => { if (n.data.record.type === 'question' && n.id !== middle) onMove(n.id) }}
    onPaneClick={onCloseAll}
    onNodeMouseEnter={(_, n) => hover(n.id)} onNodeMouseLeave={() => hover()}
    onEdgeMouseEnter={(_, e) => hover(e.id)} onEdgeMouseLeave={() => hover()}
    nodesDraggable={false} nodesConnectable={false} nodesFocusable={false} elementsSelectable={false}
    ariaLabelConfig={ariaLabels} minZoom={0.02} maxZoom={2}>
    <Hyperedges plates={plates} />
    <Controls showInteractive={false} />
  </ReactFlow></GraphContext.Provider>
}
